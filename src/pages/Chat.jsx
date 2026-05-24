import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { usePeerChat } from '../lib/usePeerChat'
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
    sendTyping,
    leave,
  } = usePeerChat({ role, hostId, keyB64, profile })

  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const scrollRef = useRef(null)
  const typingTimer = useRef(null)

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
    sendMessage(t)
    setText('')
    clearTimeout(typingTimer.current)
    sendTyping(false)
  }

  function handleInput(e) {
    setText(e.target.value)
    sendTyping(true)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => sendTyping(false), 1500)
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

  // ---- Full-screen states (error / connecting / waiting / peer-left) ----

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
  return (
    <Screen className="flex h-full flex-col">
      <Header
        status={status}
        peerProfile={peerProfile}
        myProfile={profile}
        onExit={exit}
      />

      <div
        ref={scrollRef}
        className="scroll-area mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-6"
      >
        {status === 'waiting' && (
          <InvitePanel
            inviteLink={inviteLink}
            copied={copied}
            onCopy={copyLink}
          />
        )}

        {status === 'peer-left' && (
          <SystemNote text="Your chat partner left. This conversation is gone." />
        )}

        {messages.map((m) => (
          <Bubble
            key={m.id}
            mine={m.mine}
            text={m.text}
            ts={m.ts}
            icon={m.mine ? profile.icon : peerProfile?.icon}
          />
        ))}

        {peerTyping && status === 'connected' && (
          <TypingBubble icon={peerProfile?.icon} />
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-white/10 bg-slate-950/60 px-4 py-3 backdrop-blur">
        <form
          onSubmit={handleSend}
          className="mx-auto flex w-full max-w-2xl items-end gap-2"
        >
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
            disabled={status !== 'connected'}
            placeholder={
              status === 'connected'
                ? 'Type a message…'
                : status === 'waiting'
                  ? 'Waiting for someone to join…'
                  : 'Chat ended'
            }
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={status !== 'connected' || !text.trim()}
            aria-label="Send"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 transition enabled:hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M3.4 20.4 21 12 3.4 3.6 3 10l12 2-12 2z" />
            </svg>
          </button>
        </form>
      </div>
    </Screen>
  )
}

/* ---------------------------- subcomponents ---------------------------- */

function Header({ status, peerProfile, myProfile, onExit }) {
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

  const avatar =
    status === 'connected' && peerProfile ? peerProfile.icon : '👻'

  return (
    <header className="border-b border-white/10 bg-slate-950/60 backdrop-blur">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
        <button
          onClick={onExit}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10"
          aria-label="Leave chat"
          title="Leave chat"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
          </svg>
        </button>
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-xl">
          {avatar}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-100">{title}</p>
          <p className="truncate text-xs text-slate-400">{subtitle}</p>
        </div>
        <LockBadge />
        <button
          onClick={onExit}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/15"
        >
          Leave
        </button>
      </div>
    </header>
  )
}

function InvitePanel({ inviteLink, copied, onCopy }) {
  return (
    <div className="animate-in mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur">
      <div className="mb-3 flex justify-center">
        <Spinner className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-slate-100">
        Your room is ready
      </h2>
      <p className="mb-4 mt-1 text-sm text-slate-400">
        Send this link to one person. The chat starts the moment they open it.
      </p>

      <div className="flex items-stretch gap-2">
        <input
          readOnly
          value={inviteLink}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-300 outline-none"
        />
        <button
          onClick={onCopy}
          className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          {copied ? 'Copied!' : 'Copy'}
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

function Bubble({ mine, text, ts, icon }) {
  return (
    <div
      className={`animate-in flex items-end gap-2 ${
        mine ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-base">
        {icon || (mine ? '🙂' : '👻')}
      </div>
      <div
        className={`max-w-[75%] rounded-2xl px-3.5 py-2 ${
          mine
            ? 'rounded-br-md bg-emerald-500 text-slate-950'
            : 'rounded-bl-md bg-slate-800 text-slate-100'
        }`}
      >
        <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
          {text}
        </p>
        <p
          className={`mt-1 text-right text-[10px] ${
            mine ? 'text-emerald-950/60' : 'text-slate-400'
          }`}
        >
          {formatTime(ts)}
        </p>
      </div>
    </div>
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

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}
