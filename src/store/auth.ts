import { create } from 'zustand'
import { authApi } from '@/api/endpoints'
import { tokenStore } from '@/api/client'
import type { CurrentUser } from '@/types'

interface AuthState {
  user: CurrentUser | null
  loading: boolean
  booted: boolean
  login: (username: string, password: string) => Promise<CurrentUser>
  /** Replace the signed-in user after they edit their own profile. */
  setUser: (user: CurrentUser) => void
  logout: () => void
  boot: () => Promise<void>
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  loading: false,
  booted: false,

  async login(username, password) {
    set({ loading: true })
    try {
      const data = await authApi.login(username, password)
      tokenStore.set(data.tokens.access_token, data.tokens.refresh_token)
      set({ user: data.user, booted: true })
      return data.user
    } finally {
      set({ loading: false })
    }
  },

  setUser(user) {
    set({ user })
  },

  logout() {
    tokenStore.clear()
    set({ user: null })
  },

  /** Restore the session on a hard refresh, if the stored token still works. */
  async boot() {
    if (!tokenStore.access()) {
      set({ booted: true })
      return
    }
    try {
      set({ user: await authApi.me() })
    } catch {
      tokenStore.clear()
      set({ user: null })
    } finally {
      set({ booted: true })
    }
  },
}))

/** Permission check that mirrors the backend: super admin bypasses everything. */
export function usePermission() {
  const user = useAuth((s) => s.user)
  const can = (...codes: string[]) => {
    if (!user) return false
    if (user.is_superadmin) return true
    return codes.some((c) => user.permission_codes.includes(c))
  }
  const isAdminSide = Boolean(
    user?.is_superadmin || user?.permission_codes.includes('project.view_all'),
  )
  return { user, can, isAdminSide }
}
