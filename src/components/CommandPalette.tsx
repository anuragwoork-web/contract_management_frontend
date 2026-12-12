import {
  useCallback, useDeferredValue, useEffect, useMemo, useRef, useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Building2, CornerDownLeft, FileStack, FolderTree, KeyRound, LayoutDashboard,
  LibraryBig, LogOut, Mail, Plus, Search, Shield, UserRound, Users,
} from 'lucide-react'
import { projectApi } from '@/api/endpoints'
import { useAuth, usePermission } from '@/store/auth'
import { FADE } from './motion'

interface Command {
  id: string
  label: string
  hint?: string
  group: string
  icon: React.ComponentType<{ className?: string }>
  perms?: string[]
  run: () => void
  keywords?: string
}

/**
 * The command palette — ⌘K / Ctrl+K.
 *
 * It is the fastest route to anywhere in the product for someone who already
 * knows where they are going, and it doubles as the global project search,
 * so the two are one keystroke rather than two separate habits.
 */
export default function CommandPalette({
  open, onClose,
}: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { can } = usePermission()
  const logout = useAuth((s) => s.logout)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  // The typed value drives the list immediately; the server search lags a
  // render behind so a fast typist does not queue a request per keystroke.
  const deferred = useDeferredValue(query)

  const go = useCallback((to: string) => { navigate(to); onClose() }, [navigate, onClose])

  const commands: Command[] = useMemo(() => [
    { id: 'dash', label: 'Go to Dashboard', group: 'Navigate',
      icon: LayoutDashboard, run: () => go('/'), keywords: 'home overview' },
    { id: 'projects', label: 'Go to Projects', group: 'Navigate',
      icon: FileStack, perms: ['project.view'], run: () => go('/projects'),
      keywords: 'contracts list' },
    { id: 'search', label: 'Document Search', group: 'Navigate',
      icon: Search, perms: ['search.semantic'], run: () => go('/search'),
      keywords: 'semantic vector find' },
    { id: 'mail', label: 'Communication', group: 'Navigate',
      icon: Mail, perms: ['mail.view'], run: () => go('/mail'),
      keywords: 'letters inbox correspondence' },
    { id: 'new-project', label: 'Create a project', hint: 'Opens the new contract form',
      group: 'Actions', icon: Plus, perms: ['project.create'],
      run: () => go('/projects/new'), keywords: 'add new contract' },
    { id: 'contractors', label: 'Contractors', group: 'Administration',
      icon: Building2, perms: ['contractor.create', 'contractor.update'],
      run: () => go('/admin/contractors') },
    { id: 'users', label: 'Users', group: 'Administration',
      icon: Users, perms: ['user.view'], run: () => go('/admin/users') },
    { id: 'roles', label: 'Roles & Access', group: 'Administration',
      icon: Shield, perms: ['role.view'], run: () => go('/admin/roles') },
    { id: 'sectors', label: 'Sectors', group: 'Administration',
      icon: FolderTree, perms: ['sector.manage'], run: () => go('/admin/sectors') },
    { id: 'templates', label: 'Templates', group: 'Administration',
      icon: LibraryBig, perms: ['template.manage'], run: () => go('/admin/templates') },
    { id: 'profile', label: 'My profile', group: 'Account',
      icon: UserRound, run: () => go('/profile'),
      keywords: 'account details name email mobile' },
    { id: 'password', label: 'Change password', group: 'Account',
      icon: KeyRound, run: () => go('/profile#password'),
      keywords: 'account security' },
    { id: 'logout', label: 'Sign out', group: 'Account',
      icon: LogOut, run: () => { logout(); navigate('/login', { replace: true }) } },
  ], [go, logout, navigate])

  /* Projects matching what was typed, so a contract is reachable by name. */
  const { data: projects } = useQuery({
    queryKey: ['palette-projects', deferred],
    queryFn: () => projectApi.list({ q: deferred, page: 1, page_size: 6 }),
    enabled: open && deferred.trim().length >= 2 && can('project.view'),
    staleTime: 30_000,
  })

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = commands
      .filter((c) => !c.perms || can(...c.perms))
      .filter((c) => !q ||
        c.label.toLowerCase().includes(q) ||
        c.keywords?.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q))

    const projectItems: Command[] = (projects?.items ?? []).map((p) => ({
      id: `project-${p.id}`,
      label: p.abbreviated_title,
      hint: p.project_code ?? p.agency_name,
      group: 'Projects',
      icon: FileStack,
      run: () => go(`/projects/${p.id}`),
    }))

    return [...projectItems, ...matched]
  }, [commands, query, can, projects, go])

  /* Reset the cursor whenever the result set changes underneath it. */
  useEffect(() => { setCursor(0) }, [query, projects])
  useEffect(() => { if (!open) setQuery('') }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key === 'ArrowDown') {
        e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault(); setCursor((c) => Math.max(c - 1, 0))
      } else if (e.key === 'Enter') {
        e.preventDefault(); results[cursor]?.run()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, results, cursor, onClose])

  /* Keep the highlighted row in view when arrowing past the fold. */
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  /* Group headings, without repeating one for consecutive rows. */
  let lastGroup = ''

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-palette flex items-start justify-center
                        p-4 pt-[12vh]">
          <motion.div
            variants={FADE} initial="hidden" animate="visible" exit="exit"
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[3px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog" aria-modal="true" aria-label="Command palette"
            className="relative w-full max-w-2xl bg-surface rounded-2xl shadow-xl
                       ring-1 ring-slate-900/[0.06] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 h-14
                            border-b hairline border-b-[1px]">
              <Search className="w-4.5 h-4.5 w-[1.125rem] h-[1.125rem]
                                 text-ink-subtle shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects, jump to a page, run an action…"
                aria-label="Command palette search"
                className="flex-1 bg-transparent border-0 outline-none text-base
                           text-ink placeholder:text-ink-subtle"
              />
              <kbd className="hidden sm:block text-2xs font-medium text-ink-subtle
                              px-1.5 py-1 rounded-md bg-slate-100">
                ESC
              </kbd>
            </div>

            <div ref={listRef} className="max-h-[22rem] scroll-area p-2">
              {results.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted">
                  Nothing matches “{query}”.
                </p>
              ) : (
                results.map((cmd, i) => {
                  const showGroup = cmd.group !== lastGroup
                  lastGroup = cmd.group
                  const active = i === cursor
                  return (
                    <div key={cmd.id}>
                      {showGroup && (
                        <p className="section-title px-3 pt-3 pb-1.5">{cmd.group}</p>
                      )}
                      <button
                        data-active={active}
                        onMouseEnter={() => setCursor(i)}
                        onClick={cmd.run}
                        className={clsx(
                          'w-full flex items-center gap-3 px-3 h-11 rounded-xl',
                          'text-left transition-colors',
                          active ? 'bg-brand-50 text-brand-900' : 'hover:bg-slate-50',
                        )}
                      >
                        <cmd.icon className={clsx(
                          'w-4 h-4 shrink-0',
                          active ? 'text-brand-600' : 'text-ink-subtle',
                        )} />
                        <span className="flex-1 min-w-0 truncate text-sm font-medium">
                          {cmd.label}
                        </span>
                        {cmd.hint && (
                          <span className="text-2xs text-ink-subtle truncate max-w-[10rem]">
                            {cmd.hint}
                          </span>
                        )}
                        {active && (
                          <CornerDownLeft className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                        )}
                      </button>
                    </div>
                  )
                })
              )}
            </div>

            <div className="flex items-center gap-4 px-4 py-2.5 bg-slate-50/80
                            border-t hairline border-t-[1px] text-2xs text-ink-subtle">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-surface shadow-xs">↑↓</kbd>
                navigate
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-surface shadow-xs">↵</kbd>
                open
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
