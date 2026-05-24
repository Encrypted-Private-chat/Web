import { createContext, useCallback, useContext, useState } from 'react'

const AppContext = createContext(null)

const PROFILE_KEY = 'gc_profile'

/**
 * Holds the current user's ephemeral identity (name, age, icon).
 * Stored in sessionStorage so a refresh mid-session doesn't lose it,
 * but it never touches localStorage or any server — close the tab and
 * the identity is gone.
 */
export function AppProvider({ children }) {
  const [profile, setProfileState] = useState(() => {
    try {
      const raw = sessionStorage.getItem(PROFILE_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })

  const setProfile = useCallback((p) => {
    sessionStorage.setItem(PROFILE_KEY, JSON.stringify(p))
    setProfileState(p)
  }, [])

  const clearProfile = useCallback(() => {
    sessionStorage.removeItem(PROFILE_KEY)
    setProfileState(null)
  }, [])

  return (
    <AppContext.Provider value={{ profile, setProfile, clearProfile }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within an AppProvider')
  return ctx
}
