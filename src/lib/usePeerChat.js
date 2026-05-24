import { useCallback, useEffect, useRef, useState } from 'react'
import Peer from 'peerjs'
import {
  base64ToBytes,
  bytesToBase64,
  decrypt,
  encrypt,
  exportKey,
  generateKey,
  importKey,
} from './crypto'

// Files are sent over the same encrypted channel, split into chunks so a
// single WebRTC message never gets too large. Cap the total size to keep the
// transfer snappy in the browser.
export const MAX_FILE_BYTES = 50 * 1024 * 1024 // 50 MB
const CHUNK_BYTES = 16 * 1024 // 16 KB of raw bytes per chunk

/**
 * Manages a single 1:1 peer-to-peer chat session.
 *
 * - role "host": generates an encryption key + a peer id, then waits for
 *   one incoming connection. Exposes `shareKey` so the UI can build an
 *   invite link.
 * - role "join": imports the key from the invite link and dials the host.
 *
 * Text, files, replies and typing all travel AES-GCM encrypted, and nothing
 * is ever persisted — when the component unmounts (tab close, navigate away)
 * the peer is destroyed, object URLs are revoked, and everything vanishes.
 *
 * Status values: creating | waiting | connecting | connected | peer-left | error
 */
export function usePeerChat({ role, hostId, keyB64, profile }) {
  const [status, setStatus] = useState('creating')
  const [errorMsg, setErrorMsg] = useState('')
  const [myId, setMyId] = useState(null)
  const [shareKey, setShareKey] = useState(role === 'host' ? null : keyB64)
  const [messages, setMessages] = useState([])
  const [peerProfile, setPeerProfile] = useState(null)
  const [peerTyping, setPeerTyping] = useState(false)

  const peerRef = useRef(null)
  const connRef = useRef(null)
  const cryptoKeyRef = useRef(null)
  const profileRef = useRef(profile)
  profileRef.current = profile

  // In-flight incoming file buffers, keyed by file id; and every object URL
  // we create so we can revoke them on teardown (avoids memory leaks).
  const incomingRef = useRef({})
  const objectUrlsRef = useRef([])

  const updateMessage = useCallback((id, patch) => {
    setMessages((arr) => arr.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  }, [])

  // Low-level send: encrypts a JSON payload and pushes it down the channel.
  const send = useCallback(async (payload) => {
    const conn = connRef.current
    const key = cryptoKeyRef.current
    if (!conn || !conn.open || !key) return
    try {
      const cipher = await encrypt(key, JSON.stringify(payload))
      conn.send(cipher)
    } catch (e) {
      console.error('Failed to send:', e)
    }
  }, [])

  const sendMessage = useCallback(
    async (text, replyTo) => {
      const id = crypto.randomUUID()
      const ts = Date.now()
      const reply = makeReplyMeta(replyTo)
      await send({ t: 'msg', id, text, ts, reply })
      setMessages((arr) => [...arr, { id, text, mine: true, ts, reply }])
    },
    [send],
  )

  const sendFile = useCallback(
    async (file, replyTo) => {
      const conn = connRef.current
      const key = cryptoKeyRef.current
      if (!conn || !conn.open || !key) return

      const id = crypto.randomUUID()
      const ts = Date.now()
      const mime = file.type || 'application/octet-stream'
      const kind = mime.startsWith('image/')
        ? 'image'
        : mime.startsWith('video/')
          ? 'video'
          : 'file'
      const reply = makeReplyMeta(replyTo)

      // Local echo: we already have the file, so preview it directly.
      const localUrl = URL.createObjectURL(file)
      objectUrlsRef.current.push(localUrl)
      setMessages((arr) => [
        ...arr,
        {
          id,
          mine: true,
          ts,
          kind,
          name: file.name,
          mime,
          size: file.size,
          url: localUrl,
          status: 'done',
          progress: 1,
          reply,
        },
      ])

      await send({
        t: 'file-meta',
        id,
        ts,
        name: file.name,
        mime,
        size: file.size,
        kind,
        reply,
      })

      const bytes = new Uint8Array(await file.arrayBuffer())
      for (let off = 0, seq = 0; off < bytes.length; off += CHUNK_BYTES, seq++) {
        if (!connRef.current?.open) break // peer left mid-transfer
        const slice = bytes.subarray(off, off + CHUNK_BYTES)
        await send({ t: 'file-chunk', id, seq, data: bytesToBase64(slice) })
        // Yield occasionally so the channel buffer can drain.
        if ((seq & 7) === 7) await new Promise((r) => setTimeout(r, 0))
      }
      await send({ t: 'file-end', id })
    },
    [send],
  )

  const sendTyping = useCallback((on) => send({ t: 'typing', on: !!on }), [send])

  const leave = useCallback(() => {
    try {
      connRef.current?.close()
    } catch {
      /* ignore */
    }
    try {
      peerRef.current?.destroy()
    } catch {
      /* ignore */
    }
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
    objectUrlsRef.current = []
  }, [])

  useEffect(() => {
    let cancelled = false

    function handleIncoming(msg) {
      if (msg.t === 'profile') {
        setPeerProfile(msg.profile)
      } else if (msg.t === 'msg') {
        setPeerTyping(false)
        setMessages((arr) => [
          ...arr,
          { id: msg.id, text: msg.text, mine: false, ts: msg.ts, reply: msg.reply },
        ])
      } else if (msg.t === 'typing') {
        setPeerTyping(msg.on)
      } else if (msg.t === 'file-meta') {
        setPeerTyping(false)
        incomingRef.current[msg.id] = {
          mime: msg.mime,
          size: msg.size,
          chunks: [],
          received: 0,
          lastTick: -1,
        }
        setMessages((arr) => [
          ...arr,
          {
            id: msg.id,
            mine: false,
            ts: msg.ts,
            kind: msg.kind,
            name: msg.name,
            mime: msg.mime,
            size: msg.size,
            url: null,
            status: 'receiving',
            progress: 0,
            reply: msg.reply,
          },
        ])
      } else if (msg.t === 'file-chunk') {
        const f = incomingRef.current[msg.id]
        if (!f) return
        const bytes = base64ToBytes(msg.data)
        f.chunks[msg.seq] = bytes
        f.received += bytes.length
        const progress = f.size ? Math.min(1, f.received / f.size) : 0
        const tick = Math.floor(progress * 50) // throttle re-renders
        if (tick !== f.lastTick) {
          f.lastTick = tick
          updateMessage(msg.id, { progress })
        }
      } else if (msg.t === 'file-end') {
        const f = incomingRef.current[msg.id]
        if (!f) return
        const blob = new Blob(f.chunks, {
          type: f.mime || 'application/octet-stream',
        })
        const url = URL.createObjectURL(blob)
        objectUrlsRef.current.push(url)
        delete incomingRef.current[msg.id]
        updateMessage(msg.id, { url, status: 'done', progress: 1 })
      }
    }

    function wireConnection(conn) {
      connRef.current = conn

      conn.on('open', () => {
        if (cancelled) return
        setStatus('connected')
        // Introduce ourselves over the encrypted channel.
        send({ t: 'profile', profile: profileRef.current })
      })

      conn.on('data', async (data) => {
        if (cancelled) return
        try {
          const json = await decrypt(cryptoKeyRef.current, data)
          handleIncoming(JSON.parse(json))
        } catch (e) {
          console.error('Could not decrypt message:', e)
        }
      })

      conn.on('close', () => {
        if (cancelled) return
        connRef.current = null
        setPeerTyping(false)
        setStatus('peer-left')
      })

      conn.on('error', (e) => console.error('Connection error:', e))
    }

    async function init() {
      // Establish the shared encryption key.
      let cryptoKey
      try {
        if (role === 'host') {
          cryptoKey = await generateKey()
          setShareKey(await exportKey(cryptoKey))
        } else {
          if (!hostId || !keyB64) {
            setErrorMsg('This invite link is incomplete or invalid.')
            setStatus('error')
            return
          }
          cryptoKey = await importKey(keyB64)
        }
      } catch {
        setErrorMsg('Could not set up encryption for this chat.')
        setStatus('error')
        return
      }
      if (cancelled) return
      cryptoKeyRef.current = cryptoKey

      // Connect to the free PeerJS broker (signaling only — message content
      // never passes through it).
      const peer = new Peer()
      peerRef.current = peer

      peer.on('open', (id) => {
        if (cancelled) return
        setMyId(id)
        if (role === 'host') {
          setStatus('waiting')
        } else {
          setStatus('connecting')
          const conn = peer.connect(hostId, { reliable: true })
          wireConnection(conn)
        }
      })

      if (role === 'host') {
        peer.on('connection', (conn) => {
          // 1:1 only — politely reject a second guest.
          if (connRef.current) {
            conn.on('open', () => conn.close())
            return
          }
          wireConnection(conn)
        })
      }

      peer.on('disconnected', () => {
        // Lost the broker socket; try to get it back (keeps same id).
        if (!cancelled) {
          try {
            peer.reconnect()
          } catch {
            /* ignore */
          }
        }
      })

      peer.on('error', (err) => {
        if (cancelled) return
        console.error('Peer error:', err)
        setErrorMsg(friendlyPeerError(err))
        setStatus('error')
      })
    }

    init()

    return () => {
      cancelled = true
      leave()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, hostId, keyB64])

  return {
    status,
    errorMsg,
    myId,
    shareKey,
    messages,
    peerProfile,
    peerTyping,
    sendMessage,
    sendFile,
    sendTyping,
    leave,
  }
}

/** Compact, transferable description of a message being replied to. */
function makeReplyMeta(m) {
  if (!m) return undefined
  let text
  if (m.kind === 'image') text = '📷 Photo'
  else if (m.kind === 'video') text = '🎬 Video'
  else if (m.kind === 'file') text = '📎 ' + (m.name || 'File')
  else text = m.text || ''
  // authorMine is relative to the sender; the receiver flips it for display.
  return { id: m.id, text: text.slice(0, 140), authorMine: !!m.mine }
}

function friendlyPeerError(err) {
  switch (err?.type) {
    case 'peer-unavailable':
      return 'That chat could not be reached. The host may have left or the link expired.'
    case 'network':
      return 'Network problem reaching the signaling server. Check your connection.'
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'The matchmaking server is unavailable right now. Try again in a moment.'
    case 'browser-incompatible':
      return 'This browser does not support the WebRTC features required.'
    default:
      return 'Something went wrong establishing the connection.'
  }
}
