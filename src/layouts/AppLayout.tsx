import { useEffect, useMemo, useState } from 'react'
import {
  NavLink, Outlet, useLocation, useNavigate,
} from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import RouteErrorBoundary from '@/components/RouteErrorBoundary'
import {
  Bell, BookOpen, Building2, Check, ChevronDown, ChevronsUpDown, Command, Database,
  FileStack, FolderTree, KeyRound, LayoutDashboard, LibraryBig, LogOut, Mail,
  MailWarning, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, Plus, Search, Shield,
  Sparkles, UserRound, Users,
} from 'lucide-react'
import { dashboardApi } from '@/api/endpoints'
import { useAuth, usePermission } from '@/store/auth'
import { Avatar } from '@/components/ui'
import CommandPalette from '@/components/CommandPalette'
import { FADE, POPOVER, SPRING } from '@/components/motion'

const SIDEBAR_KEY = 'cms.sidebar-collapsed'
const GROUPS_KEY = 'cms.sidebar-folded-groups'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  perms?: string[]
  /** Reads a badge count off the dashboard summary, when there is one. */
  badge?: 'unread'
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/projects', label: 'Projects', icon: FileStack, perms: ['project.view'] },
      { to: '/search', label: 'Document Search', icon: Search, perms: ['search.semantic'] },
      { to: '/mail', label: 'Communication', icon: Mail, perms: ['mail.view'],
        badge: 'unread' },
      // Reference material, held per sector rather than per contract.
      { to: '/knowledge', label: 'Knowledge Base', icon: BookOpen,
        perms: ['knowledge.view'] },
      // Mailboxes is hidden for now. To bring it back, restore this line and
      // import its icon:  Inbox  from lucide-react.
      // { to: '/admin/mailboxes', label: 'Mailboxes', icon: Inbox, perms: ['mail_account.view'] },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/admin/contractors', label: 'Contractors', icon: Building2,
        perms: ['contractor.create', 'contractor.update'] },
      { to: '/admin/users', label: 'Users', icon: Users, perms: ['user.view'] },
      { to: '/admin/roles', label: 'Roles & Access', icon: Shield, perms: ['role.view'] },
      { to: '/admin/sectors', label: 'Sectors', icon: FolderTree, perms: ['sector.manage'] },
      { to: '/admin/templates', label: 'Templates', icon: LibraryBig,
        perms: ['template.manage'] },
      { to: '/admin/whatsapp', label: 'WhatsApp', icon: MessageCircle,
        perms: ['whatsapp.manage'] },
    ],
  },
]

/** Path segment → the label a breadcrumb shows for it. */
const CRUMB_LABELS: Record<string, string> = {
  projects: 'Projects', search: 'Document Search', mail: 'Communication',
  admin: 'Administration', contractors: 'Contractors', users: 'Users',
  roles: 'Roles & Access', sectors: 'Sectors', templates: 'Templates',
  mailboxes: 'Mailboxes', whatsapp: 'WhatsApp', new: 'New', edit: 'Edit', profile: 'My profile',
}

export default function AppLayout() {
  const { user, can, isAdminSide } = usePermission()
  const logout = useAuth((s) => s.logout)
  const navigate = useNavigate()
  const location = useLocation()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  /*
   * Folded navigation groups, remembered. Someone who never touches
   * Administration should be able to put it away and have it stay away; the
   * group holding the current page is never folded, so the sidebar cannot
   * hide where you are.
   */
  const [folded, setFolded] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '[]') }
    catch { return [] }
  })
  function toggleGroup(name: string) {
    setFolded((prev) => {
      const next = prev.includes(name)
        ? prev.filter((g) => g !== name)
        : [...prev, name]
      try { localStorage.setItem(GROUPS_KEY, JSON.stringify(next)) } catch { /* fine */ }
      return next
    })
  }

  const visibleGroups = useMemo(
    () => NAV
      .map((g) => ({ ...g, items: g.items.filter((i) => !i.perms || can(...i.perms)) }))
      .filter((g) => g.items.length > 0),
    [can],
  )

  /* The counts behind the bell and the Communication badge. */
  const { data: summary } = useQuery({
    queryKey: ['dashboard'],
    queryFn: dashboardApi.summary,
    staleTime: 60_000,
  })
  const unread = summary?.unread_mail?.TOTAL ?? 0

  /**
   * The notification feed is derived rather than stored: the things a user
   * would want to be told about are already counted on the dashboard, and
   * inventing a separate feed would only give them a second place to go stale.
   */
  const notifications = useMemo(() => {
    if (!summary) return []
    const out: {
      id: string; title: string; body: string; tone: 'brand' | 'amber' | 'rose'
      icon: React.ComponentType<{ className?: string }>; to?: string
    }[] = []

    if (unread > 0) out.push({
      id: 'unread', tone: 'brand', icon: MailWarning,
      title: `${unread} unread letter${unread === 1 ? '' : 's'}`,
      body: 'Waiting in your correspondence boxes.', to: '/mail',
    })
    if (summary.open_drafts > 0) out.push({
      id: 'drafts', tone: 'amber', icon: Mail,
      title: `${summary.open_drafts} draft${summary.open_drafts === 1 ? '' : 's'} open`,
      body: 'Awaiting review before they can be sent.', to: '/mail',
    })
    if (summary.pending_documents > 0) out.push({
      id: 'indexing', tone: 'brand', icon: Database,
      title: `${summary.pending_documents} document${summary.pending_documents === 1 ? '' : 's'} indexing`,
      body: 'They become searchable once indexing finishes.',
    })
    if (summary.failed_documents > 0) out.push({
      id: 'failed', tone: 'rose', icon: Database,
      title: `${summary.failed_documents} document${summary.failed_documents === 1 ? '' : 's'} failed to index`,
      body: 'Usually scanned PDFs with no text layer.',
    })
    return out
  }, [summary, unread])

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  /**
   * Collapsed to icons, and remembered. A site engineer on a 13" laptop wants
   * the width back for the nineteen-column grids; someone on a desk monitor
   * does not. Per-browser, so it is a preference rather than a setting.
   */
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0') } catch { /* fine */ }
  }, [collapsed])

  /* ⌘K / Ctrl+K from anywhere, unless the user is mid-sentence in a field. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
      // The bare "/" shortcut, but not while typing into something.
      if (e.key === '/' && !paletteOpen) {
        const el = document.activeElement
        const typing = el instanceof HTMLElement &&
          (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
        if (!typing) { e.preventDefault(); setPaletteOpen(true) }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [paletteOpen])

  /* Any route change closes whatever was floating over the old page. */
  useEffect(() => {
    setMobileOpen(false); setMenuOpen(false); setNotifOpen(false)
  }, [location.pathname])

  /* Breadcrumbs, built from the URL. Numeric segments are record ids and are
     dropped — "Projects / 42" tells nobody anything. */
  const crumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean)
    const out: { label: string; to: string }[] = []
    let path = ''
    for (const p of parts) {
      path += `/${p}`
      if (/^\d+$/.test(p)) continue
      out.push({ label: CRUMB_LABELS[p] ?? p, to: path })
    }
    return out
  }, [location.pathname])

  /* ------------------------------------------------------------- sidebar */

  const sidebar = (wide: boolean) => (
    <nav className="flex flex-col w-full h-full min-h-0 bg-sidebar">
      {/* Workspace switcher. The mark stays put when the rail collapses, so
          collapsing does not make the product look like a different one. */}
      <div className={clsx('py-4 shrink-0', wide ? 'px-3' : 'px-2')}>
        <button
          type="button"
          className={clsx(
            'w-full flex items-center gap-3 rounded-xl p-2 transition-colors',
            'hover:bg-white/[0.06]', !wide && 'justify-center',
          )}
          title={wide ? undefined : (user?.contractor?.name ?? 'Authority console')}
        >
          <div className="relative shrink-0">
            <div className="absolute inset-0 rounded-xl bg-brand-gradient blur-md opacity-50" />
            <div className="relative w-9 h-9 rounded-xl bg-brand-gradient
                            grid place-items-center text-white font-bold text-sm
                            shadow-inset">
              CM
            </div>
          </div>
          {wide && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <p className="font-semibold text-white text-sm leading-tight truncate">
                  Contract Management
                </p>
                <p className="text-2xs text-onDark-muted truncate mt-0.5">
                  {user?.contractor?.name ?? 'Authority console'}
                </p>
              </div>
              <ChevronsUpDown className="w-3.5 h-3.5 text-onDark-subtle shrink-0" />
            </>
          )}
        </button>
      </div>

      {/* Quick action, always the first thing under the mark. */}
      {can('project.create') && (
        <div className={clsx('pb-3 shrink-0', wide ? 'px-3' : 'px-2')}>
          <button
            onClick={() => navigate('/projects/new')}
            title={wide ? undefined : 'New project'}
            className={clsx(
              'w-full h-9 inline-flex items-center gap-2 rounded-lg text-sm',
              'font-medium text-white bg-white/[0.08] hover:bg-white/[0.14]',
              'transition-colors ring-1 ring-inset ring-white/[0.06]',
              wide ? 'px-3' : 'justify-center px-0',
            )}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {wide && <span>New project</span>}
          </button>
        </div>
      )}

      <div className="flex-1 scroll-area py-2 px-2 space-y-6">
        {visibleGroups.map((group) => {
          /* A group containing the current page stays open regardless of the
             stored preference — folding away the page you are on would leave
             the sidebar disagreeing with the content beside it. */
          const holdsCurrent = group.items.some(
            (i) => i.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(i.to),
          )
          const isFolded = wide && folded.includes(group.group) && !holdsCurrent

          return (
          <div key={group.group}>
            {wide ? (
              <button
                type="button"
                onClick={() => toggleGroup(group.group)}
                aria-expanded={!isFolded}
                className="group/hdr w-full flex items-center gap-1.5 px-3 mb-1.5
                           text-2xs font-semibold uppercase tracking-[0.08em]
                           text-onDark-subtle hover:text-onDark-muted
                           transition-colors"
              >
                <span className="flex-1 text-left">{group.group}</span>
                <ChevronDown className={clsx(
                  'w-3 h-3 shrink-0 transition-transform duration-200',
                  'opacity-0 group-hover/hdr:opacity-100',
                  isFolded && 'rotate-180 opacity-60',
                )} />
              </button>
            ) : (
              <div className="mx-2 mb-2 h-px bg-white/[0.07]" />
            )}
            <motion.div
              initial={false}
              animate={{
                height: isFolded ? 0 : 'auto',
                opacity: isFolded ? 0 : 1,
              }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-0.5 overflow-hidden">
              {group.items.map((item) => {
                const count = item.badge === 'unread' ? unread : 0
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    // The label is the tooltip when it is not on screen, so a
                    // collapsed menu is still navigable without guessing.
                    title={wide ? undefined : item.label}
                    className={({ isActive }) => clsx(
                      'nav-item', isActive && 'nav-item-active',
                      !wide && 'justify-center px-0',
                    )}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    {wide && <span className="truncate flex-1">{item.label}</span>}
                    {count > 0 && (
                      wide ? (
                        <span className="badge bg-brand-500/20 text-brand-300
                                         tabular-nums">
                          {count}
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5
                                         rounded-full bg-brand-400" />
                      )
                    )}
                  </NavLink>
                )
              })}
            </motion.div>
          </div>
          )
        })}
      </div>

      {/* User card. It identifies the session at a glance, which matters when
          the same machine is shared between an engineer and an admin. */}
      <div className={clsx('shrink-0 p-2 border-t border-white/[0.07]',
                           wide ? 'px-3 pb-3' : 'px-2')}>
        {wide ? (
          <NavLink to="/profile" title="My profile"
                   className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04]
                              ring-1 ring-inset ring-white/[0.05]
                              hover:bg-white/[0.08] transition-colors">
            <Avatar name={user?.full_name || user?.username} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-onDark truncate">
                {user?.full_name || user?.username}
              </p>
              <p className="text-2xs text-onDark-muted truncate">
                {user?.is_superadmin
                  ? 'Super Admin'
                  : user?.role_names.join(', ') || 'No role'}
              </p>
            </div>
          </NavLink>
        ) : (
          <div className="flex justify-center py-1">
            <Avatar name={user?.full_name || user?.username} size="sm" />
          </div>
        )}

        {/* Desktop only: the drawer already closes by tapping away. */}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Expand the menu' : 'Collapse the menu'}
          aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'}
          className={clsx(
            'mt-1.5 hidden md:flex items-center gap-3 w-full h-8 rounded-lg',
            'text-xs text-onDark-subtle hover:bg-white/[0.06] hover:text-onDark-muted',
            'transition-colors', wide ? 'px-3' : 'px-0 justify-center',
          )}
        >
          {collapsed
            ? <PanelLeftOpen className="w-4 h-4 shrink-0" />
            : <PanelLeftClose className="w-4 h-4 shrink-0" />}
          {wide && <span>Collapse</span>}
        </button>
      </div>
    </nav>
  )

  /* ---------------------------------------------------------------- shell */

  return (
    <div className="min-h-screen bg-canvas">
      <a href="#main" className="sr-only-focusable fixed top-4 left-4 z-toast
                                 btn-primary">
        Skip to content
      </a>

      {/* Desktop sidebar. Fixed to the viewport rather than laid out in the
          page, so it stays put while the content scrolls — on the long grids
          the menu used to scroll away and leave nothing to navigate with.
          From md up, not lg: a 13" laptop at 150% scaling is under 1024 CSS
          pixels wide and was getting the phone drawer instead. */}
      <aside
        className={clsx(
          'hidden md:flex fixed top-0 left-0 z-40 h-screen overflow-hidden',
          'transition-[width] duration-300 ease-out',
          collapsed ? 'w-[4.5rem]' : 'w-68',
        )}
      >
        {sidebar(!collapsed)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="md:hidden fixed inset-0 z-drawer flex">
            <motion.div
              variants={FADE} initial="hidden" animate="visible" exit="exit"
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={SPRING}
              className="relative w-68 z-10 shadow-xl"
            >
              {sidebar(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* The content is inset by the sidebar's width instead of sitting beside
          it, because the sidebar is out of flow now. */}
      <div className={clsx(
        'flex flex-col min-w-0 transition-[padding] duration-300 ease-out',
        collapsed ? 'md:pl-[4.5rem]' : 'md:pl-68',
      )}>
        {/* Sticky top bar. Translucent, so content scrolling under it stays
            faintly visible rather than vanishing at a hard line. */}
        <header className="sticky top-0 z-30 h-16 flex items-center gap-3
                           px-4 lg:px-6 glass rounded-none">
          <button
            className="md:hidden btn-ghost btn-icon btn-sm"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Breadcrumbs sit where the page title would, so the top bar tells
              you where you are without duplicating the heading below it. */}
          <nav aria-label="Breadcrumb" className="hidden sm:block min-w-0">
            <ol className="flex items-center gap-1.5 text-xs min-w-0">
              <li>
                <NavLink to="/" className="text-ink-muted hover:text-brand-700
                                           transition-colors">
                  Home
                </NavLink>
              </li>
              {crumbs.map((c, i) => (
                <li key={c.to} className="flex items-center gap-1.5 min-w-0">
                  <span className="text-ink-subtle">/</span>
                  {i === crumbs.length - 1 ? (
                    <span aria-current="page"
                          className="font-semibold text-ink truncate">
                      {c.label}
                    </span>
                  ) : (
                    <NavLink to={c.to} className="text-ink-muted hover:text-brand-700
                                                  transition-colors truncate">
                      {c.label}
                    </NavLink>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          {/* Global search. A button rather than an input: it opens the
              palette, which does more than a text field could. */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="ml-auto group flex items-center gap-2.5 h-9 pl-3 pr-2
                       rounded-lg bg-slate-100/70 hover:bg-slate-100
                       text-ink-muted hover:text-ink transition-colors
                       w-9 sm:w-64 justify-center sm:justify-start"
            aria-label="Search and commands"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden sm:block flex-1 text-left text-sm">Search…</span>
            <kbd className="hidden sm:flex items-center gap-0.5 text-2xs font-medium
                            px-1.5 py-1 rounded-md bg-surface shadow-xs
                            text-ink-subtle">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>

          {/* Notification centre */}
          <div className="relative">
            <button
              onClick={() => { setNotifOpen((v) => !v); setMenuOpen(false) }}
              className="btn-ghost btn-icon relative"
              aria-label={`Notifications${notifications.length ? `, ${notifications.length} new` : ''}`}
              aria-expanded={notifOpen}
            >
              <Bell className="w-[1.125rem] h-[1.125rem]" />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full
                                 bg-brand-500 ring-2 ring-white animate-pulse-ring" />
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10"
                       onClick={() => setNotifOpen(false)} />
                  <motion.div
                    variants={POPOVER} initial="hidden" animate="visible" exit="exit"
                    className="absolute right-0 mt-2 w-80 z-20 card !rounded-2xl
                               overflow-hidden origin-top-right"
                    role="menu"
                  >
                    <div className="flex items-center justify-between px-4 py-3
                                    border-b hairline border-b-[1px]">
                      <p className="text-sm font-semibold text-ink">Notifications</p>
                      {notifications.length > 0 && (
                        <span className="badge bg-brand-50 text-brand-700">
                          {notifications.length}
                        </span>
                      )}
                    </div>

                    <div className="max-h-80 scroll-area">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-10 text-center">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50
                                          text-emerald-600 grid place-items-center
                                          mx-auto mb-3">
                            <Check className="w-5 h-5" />
                          </div>
                          <p className="text-sm font-medium text-ink">All clear</p>
                          <p className="text-xs text-ink-muted mt-1">
                            Nothing needs your attention.
                          </p>
                        </div>
                      ) : notifications.map((n) => {
                        const TONE = {
                          brand: 'bg-brand-50 text-brand-600',
                          amber: 'bg-amber-50 text-amber-600',
                          rose:  'bg-rose-50 text-rose-600',
                        }
                        return (
                          <button
                            key={n.id}
                            onClick={() => { if (n.to) navigate(n.to); setNotifOpen(false) }}
                            className="w-full flex gap-3 px-4 py-3 text-left
                                       hover:bg-slate-50 transition-colors
                                       border-b hairline border-b-[1px] last:border-0"
                          >
                            <div className={clsx(
                              'w-8 h-8 rounded-lg grid place-items-center shrink-0',
                              TONE[n.tone],
                            )}>
                              <n.icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink">{n.title}</p>
                              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                                {n.body}
                              </p>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Profile */}
          <div className="relative">
            <button
              onClick={() => { setMenuOpen((v) => !v); setNotifOpen(false) }}
              aria-expanded={menuOpen}
              aria-label="Account menu"
              className="flex items-center gap-2.5 h-9 pl-1 pr-2 rounded-lg
                         hover:bg-slate-100 transition-colors"
            >
              <Avatar name={user?.full_name || user?.username} size="sm" />
              <div className="hidden lg:block text-left min-w-0">
                <p className="text-xs font-semibold text-ink leading-tight truncate
                              max-w-[9rem]">
                  {user?.full_name || user?.username}
                </p>
                <p className="text-2xs text-ink-muted truncate max-w-[9rem]">
                  {user?.is_superadmin ? 'Super Admin' : user?.role_names[0] ?? '—'}
                </p>
              </div>
              <ChevronDown className={clsx(
                'w-3.5 h-3.5 text-ink-subtle transition-transform duration-200',
                menuOpen && 'rotate-180',
              )} />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <motion.div
                    variants={POPOVER} initial="hidden" animate="visible" exit="exit"
                    className="absolute right-0 mt-2 w-64 z-20 card !rounded-2xl
                               overflow-hidden origin-top-right"
                    role="menu"
                  >
                    <div className="px-4 py-3.5 bg-brand-soft
                                    border-b hairline border-b-[1px]">
                      <div className="flex items-center gap-3">
                        <Avatar name={user?.full_name || user?.username} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">
                            {user?.full_name || user?.username}
                          </p>
                          <p className="text-2xs text-ink-muted truncate">
                            {user?.email}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-3 border-b hairline border-b-[1px]">
                      <p className="section-title mb-1.5">Workspace</p>
                      <p className="text-xs text-slate-700 font-medium">
                        {user?.contractor?.name ?? 'Authority / Administration'}
                      </p>
                      <p className="text-2xs text-ink-muted mt-0.5">
                        {isAdminSide ? 'All contractors, all sectors' : 'Own projects only'}
                      </p>
                    </div>

                    <div className="p-1.5">
                      <button
                        onClick={() => { setMenuOpen(false); navigate('/profile') }}
                        className="w-full flex items-center gap-2.5 px-2.5 h-9
                                   rounded-lg text-xs font-medium text-slate-700
                                   hover:bg-slate-50 transition-colors"
                      >
                        <UserRound className="w-4 h-4 text-ink-subtle" />
                        My profile
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); navigate('/profile#password') }}
                        className="w-full flex items-center gap-2.5 px-2.5 h-9
                                   rounded-lg text-xs font-medium text-slate-700
                                   hover:bg-slate-50 transition-colors"
                      >
                        <KeyRound className="w-4 h-4 text-ink-subtle" />
                        Change password
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); setPaletteOpen(true) }}
                        className="w-full flex items-center gap-2.5 px-2.5 h-9
                                   rounded-lg text-xs font-medium text-slate-700
                                   hover:bg-slate-50 transition-colors"
                      >
                        <Sparkles className="w-4 h-4 text-ink-subtle" />
                        Command palette
                        <kbd className="ml-auto text-2xs px-1.5 py-0.5 rounded
                                        bg-slate-100 text-ink-subtle">⌘K</kbd>
                      </button>
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-2.5 h-9
                                   rounded-lg text-xs font-medium text-rose-600
                                   hover:bg-rose-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" /> Sign out
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/*
          Keyed on the path so every route change replays the entrance.

          No AnimatePresence and no exit here, deliberately. `Outlet` always
          renders whatever route is current, so an exiting copy of it would be
          showing the *new* page while animating the old one away — and with
          `mode="wait"` the real page is held back, unmounted, until that
          finishes. A navigation that interrupts it leaves nothing on screen.
          The entrance alone reads the same and cannot strand the page.

          The boundary is inside the key, so moving to another page clears a
          crash rather than leaving the menu pointing at a dead screen.
        */}
        <main id="main" className="flex-1 p-4 lg:p-6 xl:p-8 min-w-0">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <RouteErrorBoundary>
              <Outlet />
            </RouteErrorBoundary>
          </motion.div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
