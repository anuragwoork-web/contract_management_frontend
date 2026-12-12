import { useEffect } from 'react'
import { useAuth } from '@/store/auth'

/*
 * The old UI was removed on this branch (ui-rebuild); the new one is built here, on the approved B design.
 * Until then this keeps the session alive so the API layer can be exercised.
 */
export default function App() {
  const { booted, boot, user } = useAuth()
  useEffect(() => { boot() }, [boot])
  if (!booted) return null
  return <p style={{ font: '14px system-ui', padding: 24 }}>New UI in progress. {user ? `Signed in as ${user.username}.` : 'Not signed in.'}</p>
}
