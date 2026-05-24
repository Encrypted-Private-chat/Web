import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './context/AppContext'
import Onboarding from './pages/Onboarding'
import Lobby from './pages/Lobby'
import Chat from './pages/Chat'
import JoinEntry from './pages/JoinEntry'

export default function App() {
  const { profile } = useApp()

  return (
    <Routes>
      <Route
        path="/"
        element={profile ? <Navigate to="/lobby" replace /> : <Onboarding />}
      />
      {/* Invite links land here first so the key can be captured before
          (optionally) sending a new user through onboarding. */}
      <Route path="/join" element={<JoinEntry />} />
      <Route
        path="/lobby"
        element={profile ? <Lobby /> : <Navigate to="/" replace />}
      />
      <Route
        path="/chat"
        element={profile ? <Chat /> : <Navigate to="/" replace />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
