import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Splash } from '../components/ui'

const PENDING_JOIN_KEY = 'gc_pending_join'

/**
 * Landing point for invite links: #/join?id=<peer>&k=<key>.
 * - If the visitor already has an identity, dive straight into the chat.
 * - Otherwise stash the invite and send them through onboarding first.
 */
export default function JoinEntry() {
  const [params] = useSearchParams()
  const { profile } = useApp()
  const navigate = useNavigate()

  useEffect(() => {
    const id = params.get('id')
    const k = params.get('k')

    if (!id || !k) {
      navigate('/', { replace: true })
      return
    }

    if (profile) {
      navigate(
        `/chat?id=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`,
        { replace: true },
      )
    } else {
      sessionStorage.setItem(PENDING_JOIN_KEY, JSON.stringify({ id, k }))
      navigate('/', { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <Splash text="Opening secure chat…" />
}
