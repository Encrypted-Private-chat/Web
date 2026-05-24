import { useCallback, useEffect, useRef, useState } from 'react'
import Peer from 'peerjs'
import { decrypt, encrypt, exportKey, generateKey, importKey } from './crypto'

/**
 * Manages a single 1:1 peer-to-peer chat session.
 *
 * - role "host": generates an encryption key + a peer id, then waits for
 *   one incoming connection. Exposes `shareKey` so the UI can build an
 *   invite link.
 * - role "join": imports the key from the invite link and dials the host.
 *
 * Every message is AES-GCM encrypted before it leaves the browser, and
 * nothing is ever persisted — when the component unmounts (tab close,
 * navigate away), the peer is destroyed and all messages vanish.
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
    async (text) => {
      const msg = { t: 'msg', id: crypto.randomUUID(), text, ts: Date.now() }
      await send(msg)
      setMessages((arr) => [
        ...arr,
        { id: msg.id, text, mine: true, ts: msg.ts },
      ])
    },
    [send],
  )

  const sendTyping = useCallback(
    (on) => {
      send({ t: 'typing', on: !!on })
    },
    [send],
  )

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
          { id: msg.id, text: msg.text, mine: false, ts: msg.ts },
        ])
      } else if (msg.t === 'typing') {
        setPeerTyping(msg.on)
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

      // Connect to the free PeerJS broker (signaling only — message
      // content never passes through it).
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
    sendTyping,
    leave,
  }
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
