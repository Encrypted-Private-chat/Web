// Small shared UI pieces used across the centered "card" screens.

export function Logo({ size = 'text-2xl' }) {
  return (
    <div className={`flex items-center gap-2 font-semibold tracking-tight ${size}`}>
      <span>👻</span>
      <span className="text-white">
        Ghost<span className="text-emerald-400">Chat</span>
      </span>
    </div>
  )
}

/** Full-screen gradient background used everywhere. Uses dvh (dynamic
 *  viewport height) so mobile address bars / keyboards don't break layout. */
export function Screen({ children, className = '' }) {
  return (
    <div
      className={`min-h-[100dvh] w-full bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-slate-100 ${className}`}
    >
      {children}
    </div>
  )
}

/** Centered card layout for onboarding / lobby. Scrolls if the content is
 *  taller than the viewport (small phones, keyboard open) and respects the
 *  notch / home-indicator safe areas. */
export function CardScreen({ children }) {
  return (
    <Screen className="flex items-center justify-center overflow-y-auto p-4 [padding-bottom:max(1rem,env(safe-area-inset-bottom))] [padding-top:max(1rem,env(safe-area-inset-top))]">
      <div className="w-full max-w-md animate-in rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur-xl sm:p-8">
        {children}
      </div>
    </Screen>
  )
}

export function Splash({ text = 'Loading…' }) {
  return (
    <Screen className="flex flex-col items-center justify-center gap-4 p-6">
      <Spinner />
      <p className="text-slate-400">{text}</p>
    </Screen>
  )
}

export function Spinner({ className = 'h-8 w-8' }) {
  return (
    <svg
      className={`animate-spin text-emerald-400 ${className}`}
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4z"
      />
    </svg>
  )
}

/** Encryption pill. `compact` hides the label on small screens (keeps the
 *  lock icon), so it fits in a tight mobile chat header. */
export function LockBadge({ compact = false }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-300 sm:px-2.5">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
        <path d="M12 1a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1V6a5 5 0 0 0-5-5zm3 8H9V6a3 3 0 1 1 6 0v3z" />
      </svg>
      <span className={compact ? 'hidden sm:inline' : ''}>End-to-end encrypted</span>
    </span>
  )
}
