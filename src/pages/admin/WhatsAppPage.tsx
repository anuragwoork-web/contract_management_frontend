import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle, CheckCircle2, MessageCircle, Plug, RefreshCw, RotateCcw, Send,
  XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { whatsappApi } from '@/api/endpoints'
import {
  ConfirmDialog, EmptyState, Field, PageHeader, Pagination, Skeleton, Spinner,
  Tabs, TableSkeleton,
} from '@/components/ui'
import { fmtDateTime } from '@/utils/format'
import type {
  ConnectionCheck, HubTemplate, WhatsAppLogRow,
  WhatsAppSettings,
} from '@/types'

const KIND_LABEL: Record<string, string> = {
  DEADLINE_REMINDER: 'Deadline reminder',
  CLIENT_GREETING: 'Contractor welcome',
  PROJECT_GREETING: 'Project welcome',
  TEST: 'Test message',
}

const CHECK_TONE: Record<ConnectionCheck['state'], { ok: boolean; title: string }> = {
  ready: { ok: true, title: 'Connected' },
  not_ready: { ok: false, title: 'Hub is not ready' },
  bad_key: { ok: false, title: 'Key rejected' },
  unreachable: { ok: false, title: 'Hub not reachable' },
  no_key: { ok: false, title: 'No key saved' },
}

/** A result line that says what happened in words and an icon, not colour alone. */
function Notice({ ok, title, children }: {
  ok: boolean; title: string; children?: ReactNode
}) {
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={clsx(
        'flex gap-3 rounded-xl px-4 py-3 text-sm',
        ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800',
      )}
    >
      {ok
        ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-px" aria-hidden />
        : <XCircle className="w-5 h-5 shrink-0 mt-px" aria-hidden />}
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 break-words">{children}</div>}
      </div>
    </div>
  )
}

function SectionHead({ title, hint, action }: {
  title: string; hint?: string; action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {hint && <p className="text-sm text-ink-muted mt-0.5">{hint}</p>}
      </div>
      {action}
    </div>
  )
}

/* ------------------------------------------------------------ connection */

function ConnectionCard({ settings }: { settings: WhatsAppSettings }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(() => toForm(settings))
  const [result, setResult] = useState<ConnectionCheck | null>(null)

  useEffect(() => { setForm(toForm(settings)) }, [settings])

  const dirty = useMemo(() => {
    const base = toForm(settings)
    return form.hub_api_key.trim() !== '' ||
      (Object.keys(base) as (keyof typeof base)[])
        .some((k) => k !== 'hub_api_key' && form[k] !== base[k])
  }, [form, settings])

  const save = useMutation({
    mutationFn: () => whatsappApi.saveSettings({
      hub_base_url: form.hub_base_url,
      hub_api_key: form.hub_api_key,
      enabled: form.enabled,
    }),
    onSuccess: () => {
      toast.success('WhatsApp settings saved')
      setResult(null)
      queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
    },
  })

  const check = useMutation({
    mutationFn: whatsappApi.check,
    onSuccess: (data) => {
      setResult(data)
      if (data.state === 'ready') {
        queryClient.invalidateQueries({ queryKey: ['whatsapp', 'templates'] })
      }
    },
  })

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const keyHint = settings.key_set
    ? `A key is saved (ends in ${settings.key_hint || '····'}${
        settings.key_from === 'env' ? ', set in the server .env file' : ''
      }). Leave this blank to keep it.`
    : 'Paste the API key issued for this app in the Hub dashboard. It is shown there only once.'

  return (
    <section className="card p-5" aria-labelledby="wa-connection">
      <SectionHead
        title="Connection"
        hint="Where this app sends WhatsApp messages through, and the key it uses."
        action={
          <span className={clsx(
            'badge badge-dot',
            settings.enabled
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-slate-100 text-slate-600',
          )}>
            {settings.enabled ? 'Sending is on' : 'Sending is off'}
          </span>
        }
      />
      <h2 id="wa-connection" className="sr-only">Connection settings</h2>

      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); save.mutate() }}
      >
        <Field label="Hub URL" hint="Ends with /api on the live Hub.">
          <input
            className="input" value={form.hub_base_url}
            onChange={(e) => set('hub_base_url', e.target.value)}
            placeholder="https://notification.ecospaceinfra.com/api"
            autoComplete="off" inputMode="url"
          />
        </Field>
        <Field label="Hub API key" hint={keyHint}>
          <input
            className="input" type="password" value={form.hub_api_key}
            onChange={(e) => set('hub_api_key', e.target.value)}
            placeholder={settings.key_set ? 'Enter a new key to replace it' : 'wac_live_…'}
            autoComplete="new-password"
          />
        </Field>


        <label className="md:col-span-2 flex items-start gap-3 text-sm text-ink cursor-pointer">
          <input
            type="checkbox" className="mt-1" checked={form.enabled}
            onChange={(e) => set('enabled', e.target.checked)}
          />
          <span>
            <span className="font-medium">Send WhatsApp deadline alerts and welcome messages</span>
            <span className="block text-ink-muted">
              Turn this off to stop every automatic WhatsApp message. Test
              messages from this page still need the connection to work.
            </span>
          </span>
        </label>

        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button className="btn-primary" type="submit" disabled={!dirty || save.isPending}>
            {save.isPending ? <Spinner className="w-4 h-4" /> : null}
            Save settings
          </button>
          <button
            className="btn-secondary" type="button"
            onClick={() => check.mutate()}
            disabled={dirty || check.isPending}
          >
            {check.isPending ? <Spinner className="w-4 h-4" /> : <Plug className="w-4 h-4" aria-hidden />}
            Check connection
          </button>
          {dirty && (
            <span className="text-sm text-ink-muted">
              Save your changes first, then check the connection.
            </span>
          )}
        </div>
      </form>

      {result && (
        <div className="mt-4">
          <Notice ok={CHECK_TONE[result.state].ok} title={CHECK_TONE[result.state].title}>
            {result.message}
          </Notice>
        </div>
      )}
    </section>
  )
}

function toForm(s: WhatsAppSettings) {
  return {
    hub_base_url: s.hub_base_url,
    hub_api_key: '',
    enabled: s.enabled,
  }
}

/* ------------------------------------------------------------- templates */

const keyOf = (name: string, language: string) => (name ? `${name}|${language}` : '')

/** What is wrong with a chosen template, in words. Null means it is usable. */
function templateProblem(
  value: string, expected: number, templates: HubTemplate[],
): { ok: boolean; text: string } {
  if (!value) {
    return { ok: false, text: 'Nothing chosen. Messages of this kind fail until you choose a template.' }
  }
  const t = templates.find((x) => keyOf(x.name, x.language) === value)
  if (!t) {
    return { ok: false, text: 'This template is not in the Hub any more. Choose another one.' }
  }
  if ((t.status ?? '').toUpperCase() !== 'APPROVED') {
    return { ok: false, text: `Status is ${t.status ?? 'unknown'}, not APPROVED.` }
  }
  if (t.variable_count !== expected) {
    return {
      ok: false,
      text: `This template has ${t.variable_count} variable${t.variable_count === 1 ? '' : 's'}, but this message fills ${expected}.`,
    }
  }
  return { ok: true, text: `Approved, ${t.variable_count} variables. Ready to use.` }
}

function TemplatesCard({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['whatsapp', 'templates'], queryFn: whatsappApi.templates,
    enabled, retry: false,
  })

  const saved = useMemo(
    () => Object.fromEntries(
      (data?.purposes ?? []).map((p) => [p.kind, keyOf(p.name, p.language)]),
    ) as Record<string, string>,
    [data],
  )
  const [choice, setChoice] = useState<Record<string, string>>({})
  useEffect(() => { setChoice(saved) }, [saved])

  const changed = (data?.purposes ?? []).some((p) => (choice[p.kind] ?? '') !== saved[p.kind])

  const save = useMutation({
    mutationFn: () => {
      const pick = (kind: string) => {
        const [name = '', language = ''] = (choice[kind] ?? '').split('|')
        return { name, language }
      }
      const d = pick('DEADLINE_REMINDER')
      const c = pick('CLIENT_GREETING')
      const p = pick('PROJECT_GREETING')
      return whatsappApi.saveSettings({
        template_deadline_reminder: d.name, language_deadline_reminder: d.language,
        template_client_greeting: c.name, language_client_greeting: c.language,
        template_project_greeting: p.name, language_project_greeting: p.language,
      })
    },
    onSuccess: () => {
      toast.success('Templates saved')
      queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
    },
  })

  const templates = data?.templates ?? []

  return (
    <section className="card p-5">
      <SectionHead
        title="Templates"
        hint="Everything here is read from the Hub. Choose which approved template each message uses."
        action={
          <button className="btn-secondary btn-sm" onClick={() => refetch()}
                  disabled={!enabled || isFetching}>
            {isFetching ? <Spinner className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
            Refresh
          </button>
        }
      />
      {!enabled ? (
        <p className="text-sm text-ink-muted">
          Save a Hub API key above, then the Hub's templates are loaded here.
        </p>
      ) : isLoading ? (
        <TableSkeleton rows={3} cols={2} />
      ) : data && !data.reachable ? (
        <Notice ok={false} title="Could not load templates from the Hub">
          {data.error}
        </Notice>
      ) : data ? (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold text-ink mb-1">Which template each message uses</h3>
            <ul className="divide-y divide-slate-100">
              {data.purposes.map((p) => {
                const value = choice[p.kind] ?? ''
                const verdict = templateProblem(value, p.expected_variables, templates)
                const inList = templates.some((t) => keyOf(t.name, t.language) === value)
                const id = `wa-pick-${p.kind}`
                return (
                  <li key={p.kind} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor={id} className="label">{p.label}</label>
                      <p className="hint">Fills {p.expected_variables} values in order.</p>
                    </div>
                    <div className="min-w-0">
                      <select
                        id={id} className="input" value={value}
                        onChange={(e) => setChoice((c) => ({ ...c, [p.kind]: e.target.value }))}
                      >
                        <option value="">Choose a template</option>
                        {value && !inList && (
                          <option value={value}>{p.name} ({p.language}), not in the Hub</option>
                        )}
                        {templates.map((t) => {
                          const approved = (t.status ?? '').toUpperCase() === 'APPROVED'
                          return (
                            <option
                              key={keyOf(t.name, t.language)} value={keyOf(t.name, t.language)}
                              disabled={!approved}
                            >
                              {t.name} ({t.language}){approved ? '' : `, ${t.status ?? 'not approved'}`}
                            </option>
                          )
                        })}
                      </select>
                      <p className="mt-2 flex items-start gap-2 text-sm">
                        {verdict.ok
                          ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden />
                          : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden />}
                        <span className={verdict.ok ? 'text-ink' : 'text-amber-800'}>{verdict.text}</span>
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button className="btn-primary" onClick={() => save.mutate()}
                      disabled={!changed || save.isPending}>
                {save.isPending ? <Spinner className="w-4 h-4" /> : null}
                Save templates
              </button>
              {changed && <span className="text-sm text-ink-muted">You have unsaved changes.</span>}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink mb-1">
              Available in the Hub ({templates.length})
            </h3>
            {templates.length === 0 ? (
              <p className="text-sm text-ink-muted">
                The Hub has no templates for this app yet. Create and approve
                one in the Hub, run Sync there, then press Refresh.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {templates.map((t) => (
                  <li key={keyOf(t.name, t.language)} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-medium text-ink break-all">{t.name}</span>
                      <span className="text-xs text-ink-muted">{t.language}</span>
                      {t.category && <span className="text-xs text-ink-muted">{t.category}</span>}
                      <span className="text-xs text-ink-muted">
                        {t.variable_count} variable{t.variable_count === 1 ? '' : 's'}
                      </span>
                      <span className={clsx(
                        'badge',
                        (t.status ?? '').toUpperCase() === 'APPROVED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800',
                      )}>
                        {t.status ?? 'Unknown'}
                      </span>
                    </div>
                    {t.body_text && (
                      <p className="text-sm text-ink-muted whitespace-pre-line">{t.body_text}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}

/* ------------------------------------------------------------- test send */

function TestSendCard({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['whatsapp', 'templates'], queryFn: whatsappApi.templates,
    enabled, retry: false,
  })

  const approved: HubTemplate[] = useMemo(
    () => (data?.templates ?? []).filter((t) => (t.status ?? '').toUpperCase() === 'APPROVED'),
    [data],
  )
  const [picked, setPicked] = useState('')
  const [phone, setPhone] = useState('')
  const [values, setValues] = useState<string[]>([])
  const [confirm, setConfirm] = useState(false)
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null)

  const template = approved.find((t) => `${t.name}|${t.language}` === picked)

  useEffect(() => {
    setValues(Array.from({ length: template?.variable_count ?? 0 }, () => ''))
    setOutcome(null)
  }, [picked]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = useMutation({
    mutationFn: () => whatsappApi.testSend({
      template_name: template!.name,
      language: template!.language,
      phone_number: phone.trim(),
      variables: Object.fromEntries(values.map((v, i) => [`variable_${i + 1}`, v])),
    }),
    onSuccess: (r) => {
      setConfirm(false)
      setOutcome(r.ok
        ? { ok: true, text: `Accepted by the Hub. Message id ${r.provider_ref || 'not returned'}.` }
        : { ok: false, text: r.error ?? 'The Hub did not accept the message.' })
      queryClient.invalidateQueries({ queryKey: ['whatsapp', 'log'] })
    },
    onError: () => setConfirm(false),
  })

  const ready = Boolean(template) && phone.trim().length >= 8 &&
    values.every((v) => v.trim() !== '')

  return (
    <section className="card p-5">
      <SectionHead
        title="Send a test message"
        hint="Sends a real WhatsApp message with an approved template, to the number you enter."
      />
      {!enabled ? (
        <p className="text-sm text-ink-muted">Save a Hub API key above to send a test.</p>
      ) : isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : approved.length === 0 ? (
        <p className="text-sm text-ink-muted">
          The Hub lists no approved templates for this app yet. Approve one in
          the Hub, run Sync there, then refresh the Templates card.
        </p>
      ) : (
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); if (ready) setConfirm(true) }}
        >
          <Field label="Template" required>
            <select className="input" value={picked}
                    onChange={(e) => setPicked(e.target.value)}>
              <option value="">Choose a template</option>
              {approved.map((t) => (
                <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>
                  {t.name} ({t.language})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Send to" required hint="Mobile number. A 10-digit number gets the default country code.">
            <input className="input" value={phone} inputMode="tel"
                   onChange={(e) => setPhone(e.target.value)}
                   placeholder="Mobile number" autoComplete="off" />
          </Field>

          {template && (
            <>
              <p className="md:col-span-2 text-sm text-ink-muted whitespace-pre-line
                            rounded-xl bg-slate-50 px-4 py-3">
                {template.body_text}
              </p>
              {values.map((v, i) => (
                <Field key={i} label={`Value for {{${i + 1}}}`} required>
                  <input
                    className="input" value={v}
                    onChange={(e) => setValues((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                    placeholder={template.example_values[i] ? `Example: ${template.example_values[i]}` : undefined}
                  />
                </Field>
              ))}
            </>
          )}

          <div className="md:col-span-2">
            <button className="btn-primary" type="submit" disabled={!ready || send.isPending}>
              <Send className="w-4 h-4" aria-hidden />
              Send test message
            </button>
          </div>
        </form>
      )}

      {outcome && (
        <div className="mt-4">
          <Notice ok={outcome.ok} title={outcome.ok ? 'Message sent' : 'Message not sent'}>
            {outcome.text}
          </Notice>
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        title="Send this message?"
        message={`This sends a real WhatsApp message to ${phone.trim()} using the template "${template?.name ?? ''}".`}
        confirmLabel="Send message"
        busy={send.isPending}
        onConfirm={() => send.mutate()}
        onCancel={() => setConfirm(false)}
      />
    </section>
  )
}

/* ------------------------------------------------------------------- log */

function StatusBadge({ status }: { status: WhatsAppLogRow['status'] }) {
  return status === 'SENT'
    ? <span className="badge bg-emerald-50 text-emerald-700"><CheckCircle2 className="w-3 h-3" aria-hidden />Sent</span>
    : <span className="badge bg-rose-50 text-rose-700"><XCircle className="w-3 h-3" aria-hidden />Failed</span>
}

function LogCard() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'ALL' | 'FAILED'>('ALL')
  const [page, setPage] = useState(1)
  const pageSize = 15

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['whatsapp', 'log', tab, page],
    queryFn: () => whatsappApi.log({
      status: tab === 'FAILED' ? 'FAILED' : undefined, page, page_size: pageSize,
    }),
  })

  const retry = useMutation({
    mutationFn: (id: number) => whatsappApi.retry(id),
    onSuccess: (r) => {
      if (r.ok) toast.success('Message sent')
      else toast.error(r.error ?? 'The Hub did not accept the message')
      queryClient.invalidateQueries({ queryKey: ['whatsapp', 'log'] })
    },
  })

  const rows = data?.items ?? []

  const action = (r: WhatsAppLogRow) => r.status === 'FAILED' && (
    <button className="btn-secondary btn-sm" onClick={() => retry.mutate(r.id)}
            disabled={retry.isPending && retry.variables === r.id}
            aria-label={`Retry the message to ${r.recipient}`}>
      {retry.isPending && retry.variables === r.id
        ? <Spinner className="w-3.5 h-3.5" />
        : <RotateCcw className="w-3.5 h-3.5" aria-hidden />}
      Retry
    </button>
  )

  return (
    <section className="card">
      <div className="p-5 pb-3">
        <SectionHead
          title="Recent sends"
          hint="Deadline reminders, welcome messages and tests sent through the Hub."
          action={
            <Tabs
              tabs={[{ key: 'ALL', label: 'All' }, { key: 'FAILED', label: 'Failed' }] as const}
              value={tab} onChange={(k) => { setTab(k); setPage(1) }}
            />
          }
        />
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : isError ? (
        <EmptyState
          icon={<AlertCircle className="w-6 h-6" />}
          title="Could not load the send log"
          description="The server did not answer. Try again in a moment."
          action={<button className="btn-secondary" onClick={() => refetch()}>Try again</button>}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="w-6 h-6" />}
          title={tab === 'FAILED' ? 'No failed sends' : 'No messages sent yet'}
          description={tab === 'FAILED'
            ? 'Every message so far was accepted by the Hub.'
            : 'Messages show up here once a deadline alert, a welcome message or a test goes out.'}
        />
      ) : (
        <>
          <div className="hidden md:block">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">When</th>
                  <th className="th">Type</th>
                  <th className="th">To</th>
                  <th className="th">Status</th>
                  <th className="th"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="row-hover border-t border-slate-100 align-top">
                    <td className="td whitespace-nowrap tabular-nums">{fmtDateTime(r.created_at)}</td>
                    <td className="td">
                      <p>{KIND_LABEL[r.kind] ?? r.kind}</p>
                      <p className="text-xs text-ink-muted">
                        {r.template_name}{r.project_name ? `, ${r.project_name}` : ''}
                      </p>
                    </td>
                    <td className="td tabular-nums">{r.recipient}</td>
                    <td className="td max-w-xs">
                      <StatusBadge status={r.status} />
                      {r.error && (
                        <p className="text-xs text-rose-700 mt-1 break-words">{r.error}</p>
                      )}
                    </td>
                    <td className="td text-right">{action(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="md:hidden divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <StatusBadge status={r.status} />
                  <span className="text-xs text-ink-muted tabular-nums">{fmtDateTime(r.created_at)}</span>
                </div>
                <p className="text-sm text-ink">
                  {KIND_LABEL[r.kind] ?? r.kind} to <span className="tabular-nums">{r.recipient}</span>
                </p>
                {r.error && <p className="text-xs text-rose-700 break-words">{r.error}</p>}
                {action(r)}
              </li>
            ))}
          </ul>

          <div className="p-3">
            <Pagination
              page={data!.page} pages={data!.pages} total={data!.total}
              pageSize={pageSize} onPage={setPage}
            />
          </div>
        </>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ page */

export default function WhatsAppPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['whatsapp', 'settings'], queryFn: whatsappApi.settings,
  })

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="WhatsApp"
        subtitle="Connect this app to the WhatsApp Connector Hub, test it, and see what was sent."
      />
      {isLoading ? (
        <div className="card p-5 space-y-4" aria-busy="true">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : isError || !data ? (
        <div className="card">
          <EmptyState
            icon={<AlertCircle className="w-6 h-6" />}
            title="Could not load the WhatsApp settings"
            description="The server did not answer. Try again in a moment."
            action={<button className="btn-secondary" onClick={() => refetch()}>Try again</button>}
          />
        </div>
      ) : (
        <div className="space-y-6">
          <ConnectionCard settings={data} />
          <TemplatesCard enabled={data.key_set} />
          <TestSendCard enabled={data.key_set} />
          <LogCard />
        </div>
      )}
    </div>
  )
}
