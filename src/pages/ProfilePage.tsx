import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound, Save, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { authApi } from '@/api/endpoints'
import { useAuth } from '@/store/auth'
import {
  Avatar, Field, FormSection, PageHeader, PageShell, Spinner,
} from '@/components/ui'

/**
 * The signed-in user's own page: their contact details and their password.
 *
 * Username, roles and contractor are shown but not editable here — they decide
 * what the account can reach, so they stay with the administrators.
 */
export default function ProfilePage() {
  const user = useAuth((s) => s.user)
  const setUser = useAuth((s) => s.setUser)

  const [profile, setProfile] = useState({
    full_name: '', email: '', mobile: '', designation: '',
  })
  useEffect(() => {
    if (!user) return
    setProfile({
      full_name: user.full_name ?? '',
      email: user.email ?? '',
      mobile: user.mobile ?? '',
      designation: user.designation ?? '',
    })
  }, [user])

  const dirty = Boolean(user) && (
    profile.full_name !== (user!.full_name ?? '')
    || profile.email !== (user!.email ?? '')
    || profile.mobile !== (user!.mobile ?? '')
    || profile.designation !== (user!.designation ?? ''))

  const saveProfile = useMutation({
    mutationFn: () => authApi.updateMe({
      full_name: profile.full_name.trim(),
      email: profile.email.trim(),
      mobile: profile.mobile.trim(),
      designation: profile.designation.trim(),
    }),
    onSuccess(updated) {
      setUser(updated)
      toast.success('Profile updated')
    },
  })

  // "Change password" in the account menu lands here with #password: bring
  // that section into view and put the cursor in the first box.
  const { hash } = useLocation()
  const currentPwRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (hash !== '#password') return
    const t = setTimeout(() => {
      document.getElementById('password')?.scrollIntoView({ behavior: 'smooth' })
      currentPwRef.current?.focus({ preventScroll: true })
    }, 250)
    return () => clearTimeout(t)
  }, [hash])

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [showPw, setShowPw] = useState(false)
  const mismatch = pw.confirm.length > 0 && pw.next !== pw.confirm
  const tooShort = pw.next.length > 0 && pw.next.length < 8
  const canChange = Boolean(pw.current && pw.next && pw.confirm
                            && !mismatch && !tooShort)

  const changePassword = useMutation({
    mutationFn: () => authApi.changePassword(pw.current, pw.next),
    onSuccess() {
      setPw({ current: '', next: '', confirm: '' })
      toast.success('Password changed')
    },
  })

  if (!user) return null

  const set = (key: keyof typeof profile) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setProfile((p) => ({ ...p, [key]: e.target.value }))

  return (
    <PageShell className="max-w-3xl">
      <PageHeader
        title="My profile"
        subtitle="Your contact details and password."
      />

      {/* --- who this account is ------------------------------------------ */}
      <div className="card p-5 flex items-center gap-4">
        <Avatar name={user.full_name || user.username} size="lg" />
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ink truncate">
            {user.full_name || user.username}
          </p>
          <p className="text-xs text-ink-muted truncate">
            {user.username}
            {' · '}
            {user.is_superadmin ? 'Super Admin' : user.role_names.join(', ') || 'No role'}
          </p>
          <p className="text-xs text-ink-muted truncate mt-0.5">
            {user.contractor?.name ?? 'Authority / Administration'}
          </p>
        </div>
      </div>

      {/* --- contact details ---------------------------------------------- */}
      <FormSection
        title="Profile details" icon={UserRound}
        description="Username, roles and contractor are managed by an administrator."
      >
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e: FormEvent) => { e.preventDefault(); saveProfile.mutate() }}
        >
          <Field label="Full name" required className="sm:col-span-2">
            <input className="input" value={profile.full_name}
                   onChange={set('full_name')} maxLength={150} required />
          </Field>
          <Field label="Email" required hint="Also used to sign in">
            <input className="input" type="email" value={profile.email}
                   onChange={set('email')} maxLength={180} required />
          </Field>
          <Field label="Mobile">
            <input className="input" type="tel" value={profile.mobile}
                   onChange={set('mobile')} maxLength={20} />
          </Field>
          <Field label="Designation" className="sm:col-span-2">
            <input className="input" value={profile.designation}
                   onChange={set('designation')} maxLength={120}
                   placeholder="Project Manager" />
          </Field>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-primary"
                    disabled={!dirty || saveProfile.isPending}>
              {saveProfile.isPending
                ? <Spinner className="w-4 h-4" />
                : <Save className="w-4 h-4" />}
              Save changes
            </button>
          </div>
        </form>
      </FormSection>

      {/* --- password ----------------------------------------------------- */}
      <FormSection
        id="password" title="Change password" icon={KeyRound}
        description="At least 8 characters. You stay signed in on this device."
      >
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e: FormEvent) => { e.preventDefault(); changePassword.mutate() }}
        >
          <Field label="Current password" required className="sm:col-span-2">
            <div className="relative">
              <input ref={currentPwRef}
                     className="input pr-10" type={showPw ? 'text' : 'password'}
                     value={pw.current} autoComplete="current-password"
                     onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} />
              <button type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 btn-ghost btn-xs">
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </Field>
          <Field label="New password" required
                 error={tooShort ? 'Must be at least 8 characters' : undefined}>
            <input className="input" type={showPw ? 'text' : 'password'}
                   value={pw.next} autoComplete="new-password" maxLength={128}
                   onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} />
          </Field>
          <Field label="Confirm new password" required
                 error={mismatch ? 'Does not match the new password' : undefined}>
            <input className="input" type={showPw ? 'text' : 'password'}
                   value={pw.confirm} autoComplete="new-password" maxLength={128}
                   onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
          </Field>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-primary"
                    disabled={!canChange || changePassword.isPending}>
              {changePassword.isPending
                ? <Spinner className="w-4 h-4" />
                : <KeyRound className="w-4 h-4" />}
              Change password
            </button>
          </div>
        </form>
      </FormSection>
    </PageShell>
  )
}
