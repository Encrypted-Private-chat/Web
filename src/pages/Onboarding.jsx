import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { ICONS } from '../lib/icons'
import { CardScreen, LockBadge, Logo } from '../components/ui'

const PENDING_JOIN_KEY = 'gc_pending_join'

export default function Onboarding() {
  const { setProfile } = useApp()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [icon, setIcon] = useState(null)

  const valid = name.trim().length > 0 && Number(age) > 0 && icon !== null

  function handleSubmit(e) {
    e.preventDefault()
    if (!valid) return
    setProfile({ name: name.trim(), age: Number(age), icon })

    // If the user arrived via an invite link, jump straight into that chat.
    const pending = sessionStorage.getItem(PENDING_JOIN_KEY)
    if (pending) {
      sessionStorage.removeItem(PENDING_JOIN_KEY)
      try {
        const { id, k } = JSON.parse(pending)
        navigate(
          `/chat?id=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`,
          { replace: true },
        )
        return
      } catch {
        /* fall through to lobby */
      }
    }
    navigate('/lobby', { replace: true })
  }

  return (
    <CardScreen>
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Logo size="text-3xl" />
        <p className="text-sm text-slate-400">
          Temporary, private chats that vanish when you leave.
        </p>
        <LockBadge />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-300">
            Your name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What should they call you?"
            maxLength={24}
            autoFocus
            className="w-full rounded-xl border border-white/10 bg-slate-900/60 px-4 py-2.5 text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-300">
            Age
          </label>
          <input
            type="number"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Your age"
            min={1}
            max={120}
            className="w-full rounded-xl border border-white/10 bg-slate-900/60 px-4 py-2.5 text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-300">
            Pick your avatar
          </label>
          <div className="grid grid-cols-6 gap-2">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setIcon(emoji)}
                aria-label={`Choose ${emoji}`}
                aria-pressed={icon === emoji}
                className={`flex aspect-square items-center justify-center rounded-xl border text-xl transition ${
                  icon === emoji
                    ? 'scale-105 border-emerald-400 bg-emerald-400/20 shadow-lg shadow-emerald-500/20'
                    : 'border-white/10 bg-slate-900/40 hover:border-white/30 hover:bg-slate-800/60'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={!valid}
          className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950 transition enabled:hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continue
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-500">
        Nothing here is saved to a server. Your details live only in this tab.
      </p>
    </CardScreen>
  )
}
