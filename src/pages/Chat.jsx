import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { usePeerChat, MAX_FILE_BYTES } from '../lib/usePeerChat'
import { LockBadge, Screen, Spinner } from '../components/ui'

export default function Chat() {
  const { profile } = useApp()
  const navigate = useNavigate()
  const [sp] = useSearchParams()

  const hostId = sp.get('id')
  const keyB64 = sp.get('k')
  const role = hostId ? 'join' : 'host'

  const {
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
  } = usePeerChat({ role, hostId, keyB64, profile })

  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const [replyingTo, setReplyingTo] = useState(null)
  const [attachOpen, setAttachOpen] = useState(false)
  const [fileErr, setFileErr] = useState('')
  const scrollRef = useRef(null)
  const typingTimer = useRef(null)
  const fileInputRef = useRef(null)

  const peerName = peerProfile?.name || 'Guest'

  const inviteLink =
    myId && shareKey
      ? `${window.location.href.split('#')[0]}#/join?id=${encodeURIComponent(
          myId,
        )}&k=${encodeURIComponent(shareKey)}`
      : ''

  // Keep the message list pinned to the bottom.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, peerTyping, status])

  function exit() {
    leave()
    navigate('/lobby', { replace: true })
  }

  function handleSend(e) {
    e.preventDefault()
    const t = text.trim()
    if (!t || status !== 'connected') return
    sendMessage(t, replyingTo)
    setText('')
    setReplyingTo(null)
    clearTimeout(typingTimer.current)
    sendTyping(false)
  }

  function handleInput(e) {
    setText(e.target.value)
    sendTyping(true)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => sendTyping(false), 1500)
  }

  function openPicker(accept) {
    const el = fileInputRef.current
    if (!el) return
    el.accept = accept
    el.click()
    setAttachOpen(false)
  }

  function onFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again later
    if (!file || status !== 'connected') return
    if (file.size > MAX_FILE_BYTES) {
      setFileErr(`File too large — max ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB.`)
      return
    }
    setFileErr('')
    sendFile(file, replyingTo)
    setReplyingTo(null)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink)
    } catch {
      /* clipboard may be blocked; the field is selectable as a fallback */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  function jumpTo(id) {
    const el = scrollRef.current?.querySelector(`[data-mid="${CSS.escape(id)}"]`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('ring-2', 'ring-emerald-400/70', 'rounded-2xl')
    setTimeout(
      () => el.classList.remove('ring-2', 'ring-emerald-400/70', 'rounded-2xl'),
      1200,
    )
  }

  // ---- Full-screen states (error / connecting) ----

  if (status === 'error') {
    return (
      <CenterState
        emoji="⚠️"
        title="Couldn’t connect"
        body={errorMsg || 'Something went wrong.'}
        action={<PrimaryButton onClick={exit}>Back to lobby</PrimaryButton>}
      />
    )
  }

  if (status === 'creating' || (role === 'join' && status === 'connecting')) {
    return (
      <CenterState
        spinner
        title={role === 'host' ? 'Creating your room…' : 'Connecting…'}
        body="Setting up an encrypted, direct connection."
      />
    )
  }

  // ---- Connected (or host waiting) chat shell ----
  const composerDisabled = status !== 'connected'

  return (
    <Screen className="flex h-[100dvh] flex-col">
      <Header
        status={status}
        peerProfile={peerProfile}
        onExit={exit}
      />

      <div
        ref={scrollRef}
        className="scroll-area mx-auto flex w-full min-h-0 max-w-2xl flex-1 flex-col gap-3 overflow-y-auto px-3 py-4 sm:px-4 sm:py-6"
      >
        {status === 'waiting' && (
          <InvitePanel inviteLink={inviteLink} copied={copied} onCopy={copyLink} />
        )}

        {status === 'peer-left' && (
          <SystemNote text="Your chat partner left. This conversation is gone." />
        )}

        {messages.map((m) => (
          <Bubble
            key={m.id}
            m={m}
            myIcon={profile.icon}
            peerIcon={peerProfile?.icon}
            peerName={peerName}
            onReply={() => setReplyingTo(m)}
            onJumpTo={jumpTo}
          />
        ))}

        {peerTyping && status === 'connected' && (
          <TypingBubble icon={peerProfile?.icon} />
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-white/10 bg-slate-950/60 px-3 py-2 backdrop-blur sm:px-4 [padding-bottom:max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-2xl">
          {replyingTo && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
              <div className="min-w-0 flex-1 border-l-2 border-emerald-400/60 pl-2">
                <p className="text-[11px] font-semibold text-emerald-300">
                  Replying to {replyingTo.mine ? 'yourself' : peerName}
                </p>
                <p className="truncate text-xs text-slate-300">
                  {previewText(replyingTo)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Cancel reply"
                className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {fileErr && <p className="mb-2 text-xs text-rose-400">{fileErr}</p>}

          <form onSubmit={handleSend} className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={onFileChange}
            />

            {/* Attach (photo / video / file) */}
            <div className="relative">
              {attachOpen && (
                <>
                  <div
                    className="fixed inset-0 z-0"
                    onClick={() => setAttachOpen(false)}
                  />
                  <div className="absolute bottom-12 left-0 z-10 w-40 overflow-hidden rounded-xl border border-white/10 bg-slate-900 shadow-xl">
                    <AttachItem emoji="🖼️" label="Photo" onClick={() => openPicker('image/*')} />
                    <AttachItem emoji="🎬" label="Video" onClick={() => openPicker('video/*')} />
                    <AttachItem emoji="📄" label="File" onClick={() => openPicker('')} />
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => setAttachOpen((o) => !o)}
                disabled={composerDisabled}
                aria-label="Attach photo, video or file"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 transition enabled:hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21.44 11.05l-9.19 9.19a5 5 0 0 1-7.07-7.07l9.19-9.19a3 3 0 0 1 4.24 4.24l-9.2 9.19a1 1 0 0 1-1.41-1.41l8.49-8.49" />
                </svg>
              </button>
            </div>

            <textarea
              value={text}
              onChange={handleInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend(e)
                }
              }}
              rows={1}
              disabled={composerDisabled}
              placeholder={
                status === 'connected'
                  ? 'Type a message…'
                  : status === 'waiting'
                    ? 'Waiting for someone to join…'
                    : 'Chat ended'
              }
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-base text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={composerDisabled || !text.trim()}
              aria-label="Send"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 transition enabled:hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="M3.4 20.4 21 12 3.4 3.6 3 10l12 2-12 2z" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </Screen>
  )
}

/* ---------------------------- subcomponents ---------------------------- */

function Header({ status, peerProfile, onExit }) {
  let title = 'Private chat'
  let subtitle = ''
  if (status === 'connected' && peerProfile) {
    title = peerProfile.name
    subtitle = `Age ${peerProfile.age} · connected`
  } else if (status === 'connected') {
    title = 'Connected'
    subtitle = 'Securing…'
  } else if (status === 'waiting') {
    title = 'Waiting for a guest'
    subtitle = 'Share your invite link'
  } else if (status === 'peer-left') {
    title = 'Chat ended'
    subtitle = 'Your partner left'
  }

  const avatar = status === 'connected' && peerProfile ? peerProfile.icon : '👻'

  return (
    <header className="border-b border-white/10 bg-slate-950/60 backdrop-blur [padding-top:env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
        <button
          onClick={onExit}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10"
          aria-label="Leave chat"
          title="Leave chat"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
          </svg>
        </button>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-xl">
          {avatar}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-100">{title}</p>
          <p className="truncate text-xs text-slate-400">{subtitle}</p>
        </div>
        <LockBadge compact />
        <button
          onClick={onExit}
          className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/15 sm:px-3"
        >
          Leave
        </button>
      </div>
    </header>
  )
}

function InvitePanel({ inviteLink, copied, onCopy }) {
  return (
    <div className="animate-in mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-5 text-center backdrop-blur sm:p-6">
      <div className="mb-3 flex justify-center">
        <Spinner className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-slate-100">Your room is ready</h2>
      <p className="mb-4 mt-1 text-sm text-slate-400">
        Send this link to one person. The chat starts the moment they open it.
      </p>

      <div className="flex flex-col items-stretch gap-2 sm:flex-row">
        <input
          readOnly
          value={inviteLink}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2.5 text-base text-slate-300 outline-none sm:text-sm"
        />
        <button
          onClick={onCopy}
          className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </div>

      <p className="mt-4 text-xs text-slate-500">
        🔑 The decryption key travels inside this link (after the&nbsp;
        <code className="text-slate-400">#</code>) and is never sent to any
        server. Anyone with the link can join, so share it carefully.
      </p>
    </div>
  )
}

function Bubble({ m, myIcon, peerIcon, peerName, onReply, onJumpTo }) {
  const mine = m.mine
  const icon = mine ? myIcon : peerIcon

  return (
    <div
      data-mid={m.id}
      className={`group flex items-end gap-1.5 ${
        mine ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-base">
        {icon || (mine ? '🙂' : '👻')}
      </div>

      <div
        className={`max-w-[78%] overflow-hidden ${
          mine
            ? 'rounded-2xl rounded-br-md bg-emerald-500 text-slate-950'
            : 'rounded-2xl rounded-bl-md bg-slate-800 text-slate-100'
        }`}
      >
        {m.reply && (
          <ReplyQuote
            reply={m.reply}
            mine={mine}
            peerName={peerName}
            onJumpTo={onJumpTo}
          />
        )}
        <MessageBody m={m} mine={mine} />
      </div>

      <button
        type="button"
        onClick={onReply}
        aria-label="Reply"
        className="shrink-0 self-center rounded-full p-1 text-slate-500 opacity-60 transition hover:bg-white/10 hover:text-slate-200 hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 17l-5-5 5-5" />
          <path d="M4 12h11a4 4 0 0 1 4 4v2" />
        </svg>
      </button>
    </div>
  )
}

function MessageBody({ m, mine }) {
  const timeCls = `text-right text-[10px] ${mine ? 'text-emerald-950/60' : 'text-slate-400'}`

  if (m.kind === 'image') {
    return (
      <>
        {m.url ? (
          <a href={m.url} target="_blank" rel="noreferrer">
            <img
              src={m.url}
              alt={m.name || 'image'}
              className="block max-h-72 w-full object-cover"
            />
          </a>
        ) : (
          <MediaPlaceholder m={m} label="photo" />
        )}
        <p className={`px-3 py-1 ${timeCls}`}>{formatTime(m.ts)}</p>
      </>
    )
  }

  if (m.kind === 'video') {
    return (
      <>
        {m.url ? (
          <video src={m.url} controls className="block max-h-72 w-full" />
        ) : (
          <MediaPlaceholder m={m} label="video" />
        )}
        <p className={`px-3 py-1 ${timeCls}`}>{formatTime(m.ts)}</p>
      </>
    )
  }

  if (m.kind === 'file') {
    return (
      <>
        <FileCard m={m} mine={mine} />
        <p className={`px-3 pb-1 ${timeCls}`}>{formatTime(m.ts)}</p>
      </>
    )
  }

  // text
  return (
    <div className="px-3 py-2">
      <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
        {m.text}
      </p>
      <p className={`mt-1 ${timeCls}`}>{formatTime(m.ts)}</p>
    </div>
  )
}

function MediaPlaceholder({ m, label }) {
  return (
    <div className="flex min-h-[120px] w-56 max-w-full flex-col items-center justify-center gap-2 bg-black/20 px-4 py-6 text-slate-200">
      <Spinner className="h-5 w-5" />
      <p className="text-xs">
        Receiving {label}… {Math.round((m.progress || 0) * 100)}%
      </p>
    </div>
  )
}

function FileCard({ m, mine }) {
  const receiving = m.status === 'receiving'
  const subCls = mine ? 'text-emerald-950/70' : 'text-slate-400'
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/20 text-xl">
        📎
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{m.name || 'File'}</p>
        <p className={`text-xs ${subCls}`}>
          {formatSize(m.size)}
          {receiving ? ` · ${Math.round((m.progress || 0) * 100)}%` : ''}
        </p>
        {receiving && <ProgressBar value={m.progress} />}
        {!receiving && m.url && (
          <a
            href={m.url}
            download={m.name}
            className={`text-xs font-semibold underline ${
              mine ? 'text-emerald-950' : 'text-emerald-300'
            }`}
          >
            Download
          </a>
        )}
      </div>
    </div>
  )
}

function ProgressBar({ value = 0 }) {
  return (
    <div className="mt-1 h-1 w-full overflow-hidden rounded bg-black/20">
      <div
        className="h-full bg-emerald-400 transition-all"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  )
}

function ReplyQuote({ reply, mine, peerName, onJumpTo }) {
  // authorMine is from the original sender's perspective; flip it when the
  // reply isn't ours so the label reads correctly for this viewer.
  const author = mine
    ? reply.authorMine
      ? 'You'
      : peerName
    : reply.authorMine
      ? peerName
      : 'You'

  return (
    <button
      type="button"
      onClick={() => onJumpTo?.(reply.id)}
      className={`block w-full border-l-2 px-3 pt-2 text-left ${
        mine ? 'border-emerald-900/40' : 'border-emerald-400/60'
      }`}
    >
      <span
        className={`block text-[11px] font-semibold ${
          mine ? 'text-emerald-950/80' : 'text-emerald-300'
        }`}
      >
        {author}
      </span>
      <span
        className={`block truncate text-xs ${
          mine ? 'text-emerald-950/70' : 'text-slate-300'
        }`}
      >
        {reply.text}
      </span>
    </button>
  )
}

function AttachItem({ emoji, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-200 transition hover:bg-white/10"
    >
      <span className="text-lg">{emoji}</span>
      {label}
    </button>
  )
}

function TypingBubble({ icon }) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-base">
        {icon || '👻'}
      </div>
      <div className="rounded-2xl rounded-bl-md bg-slate-800 px-4 py-3">
        <span className="flex gap-1">
          <span className="dot h-1.5 w-1.5 rounded-full bg-slate-400" />
          <span className="dot h-1.5 w-1.5 rounded-full bg-slate-400" />
          <span className="dot h-1.5 w-1.5 rounded-full bg-slate-400" />
        </span>
      </div>
    </div>
  )
}

function SystemNote({ text }) {
  return (
    <div className="mx-auto my-2 rounded-full bg-white/5 px-4 py-1.5 text-center text-xs text-slate-400">
      {text}
    </div>
  )
}

function CenterState({ emoji, spinner, title, body, action }) {
  return (
    <Screen className="flex flex-col items-center justify-center gap-4 p-6 text-center">
      {spinner ? <Spinner /> : <div className="text-5xl">{emoji}</div>}
      <h1 className="text-xl font-semibold text-slate-100">{title}</h1>
      {body && <p className="max-w-sm text-slate-400">{body}</p>}
      {action}
    </Screen>
  )
}

function PrimaryButton({ children, ...props }) {
  return (
    <button
      {...props}
      className="rounded-xl bg-emerald-500 px-5 py-2.5 font-semibold text-slate-950 transition hover:bg-emerald-400"
    >
      {children}
    </button>
  )
}

function previewText(m) {
  if (m.kind === 'image') return '📷 Photo'
  if (m.kind === 'video') return '🎬 Video'
  if (m.kind === 'file') return '📎 ' + (m.name || 'File')
  return m.text || ''
}

function formatSize(b) {
  if (b == null) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let n = b
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(i > 0 && n < 10 ? 1 : 0)} ${units[i]}`
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  } catch {
    return ''
  }
}
