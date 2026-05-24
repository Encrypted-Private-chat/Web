import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { CardScreen, LockBadge, Logo } from '../components/ui'

/** Extract { id, k } from a pasted invite link (or a bare "id k" string). */
function parseInvite(input) {
  const text = input.trim()
  if (!text) return null
  try {
    const hashPart = text.includes('#') ? text.split('#')[1] : text
    const queryPart = hashPart.includes('?') ? hashPart.split('?')[1] : hashPart
    const params = new URLSearchParams(queryPart)
    const id = params.get('id')
    const k = params.get('k')
    if (id && k) return { id, k }
  } catch {
    /* ignore */
  }
  return null
}

export default function Lobby() {
  const { profile, clearProfile } = useApp()
  const navigate = useNavigate()

  const [link, setLink] = useState('')
  const [error, setError] = useState('')

  function startChat() {
    // Host mode: the Chat page generates the key + peer id and shows the
    // invite link while it waits for someone to join.
    navigate('/chat')
  }

  function joinChat(e) {
    e.preventDefault()
    const invite = parseInvite(link)
    if (!invite) {
      setError('That doesn’t look like a valid invite link.')
      return
    }
    navigate(
      `/chat?id=${encodeURIComponent(invite.id)}&k=${encodeURIComponent(invite.k)}`,
    )
  }

  function switchIdentity() {
    clearProfile()
    navigate('/', { replace: true })
  }

  return (
    <CardScreen>
      <div className="mb-6 flex items-center justify-between gap-2">
        <Logo />
        <button
          onClick={switchIdentity}
          className="shrink-0 text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
        >
          Switch identity
        </button>
      </div>

      <div className="mb-6 flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/50 p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-2xl">
          {profile.icon}
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-100">{profile.name}</p>
          <p className="text-sm text-slate-400">Age {profile.age}</p>
        </div>
        <div className="ml-auto shrink-0">
          <LockBadge compact />
        </div>
      </div>

      {/* Option 1 — invite someone */}
      <button
        onClick={startChat}
        className="group mb-4 flex w-full items-center gap-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-500/20"
      >
        <span className="text-2xl">🔗</span>
        <span className="flex-1">
          <span className="block font-semibold text-emerald-300">
            Start a new chat
          </span>
          <span className="block text-sm text-slate-400">
            Create a private room and get a link to share.
          </span>
        </span>
        <span className="text-emerald-400 transition group-hover:translate-x-0.5">
          →
        </span>
      </button>

      {/* Option 2 — join via link */}
      <form
        onSubmit={joinChat}
        className="rounded-2xl border border-white/10 bg-slate-900/50 p-4"
      >
        <label className="mb-2 flex items-center gap-2 font-semibold text-slate-200">
          <span className="text-2xl">📥</span> Join someone’s chat
        </label>
        <input
          type="text"
          value={link}
          onChange={(e) => {
            setLink(e.target.value)
            setError('')
          }}
          placeholder="Paste the invite link here"
          className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2.5 text-base text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 sm:text-sm"
        />
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={!link.trim()}
          className="mt-3 w-full rounded-xl bg-white/10 py-2.5 font-semibold text-slate-100 transition enabled:hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Join chat
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-500">
        Chats are 1-to-1 and disappear the moment either person leaves.
      </p>
    </CardScreen>
  )
}
