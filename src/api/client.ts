import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import toast from 'react-hot-toast'
import { ApiError, problemsFrom, summarise } from '@/utils/errors'

/**
 * Where the API lives.
 *
 * Set per environment: .env for development, .env.production for the built
 * bundle. The fallback differs by mode on purpose — a production build that
 * somehow lost its variable should talk to its own origin, which at worst is
 * wrong for this deployment, rather than to a machine-local address that can
 * never work for anyone but the developer who built it.
 */
const BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:8000/api/v1' : '/api/v1')

export const ACCESS_KEY = 'cms.access_token'
export const REFRESH_KEY = 'cms.refresh_token'

export const tokenStore = {
  access: () => localStorage.getItem(ACCESS_KEY),
  refresh: () => localStorage.getItem(REFRESH_KEY),
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.access()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/** Serialise refreshes so a burst of 401s triggers exactly one token call. */
let refreshing: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  const refresh = tokenStore.refresh()
  if (!refresh) return null
  try {
    const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {
      refresh_token: refresh,
    })
    tokenStore.set(data.access_token, data.refresh_token)
    return data.access_token
  } catch {
    tokenStore.clear()
    return null
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ detail?: string | { msg: string }[] }>) => {
    const original = error.config as InternalAxiosRequestConfig & {
      _retried?: boolean
    }

    if (error.response?.status === 401 && original && !original._retried) {
      original._retried = true
      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null
      })
      const token = await refreshing
      if (token) {
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      }
      // Refresh failed for good — bounce to the login screen.
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }
    }

    const detail = error.response?.data?.detail
    const problems = problemsFrom(detail)

    let message = 'Something went wrong'
    if (typeof detail === 'string') message = detail
    // A rejected field says which field, in the words on the form. Anything
    // less makes a form of eighty boxes a guessing game.
    else if (problems.length) message = summarise(problems)
    else if (error.message) message = error.message

    // 401s during boot are expected; don't shout about them.
    if (error.response?.status !== 401) toast.error(message)
    return Promise.reject(
      new ApiError(message, problems, error.response?.status),
    )
  },
)

export function downloadUrl(documentId: number, inline = true) {
  const token = tokenStore.access() ?? ''
  return `${BASE_URL}/documents/${documentId}/download?inline=${inline}&token=${token}`
}
