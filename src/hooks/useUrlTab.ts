import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * A tab that lives in the URL instead of in component state, so a refresh —
 * or a bookmark, or a link pasted to a colleague — lands back on the same tab
 * rather than snapping to the first one.
 *
 * Unknown values fall back to `fallback`, so a hand-edited or stale URL can
 * never leave the page with nothing rendered. Switching tabs *replaces* the
 * history entry: Back should leave the page, not walk through every tab the
 * user happened to look at.
 */
export function useUrlTab<T extends string>(
  key: string, allowed: readonly T[], fallback: T,
): [T, (next: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(key)
  const value = (allowed as readonly string[]).includes(raw ?? '')
    ? (raw as T)
    : fallback

  const set = useCallback((next: T) => {
    setParams(prev => {
      const copy = new URLSearchParams(prev)
      if (next === fallback) copy.delete(key)   // keep the default URL clean
      else copy.set(key, next)
      return copy
    }, { replace: true })
  }, [key, fallback, setParams])

  return [value, set]
}
