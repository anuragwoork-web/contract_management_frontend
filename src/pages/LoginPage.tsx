import { useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle, ArrowRight, Building, Eye, EyeOff,
  Lock, Route, ShieldCheck, Sparkles, TrainFront, TramFront, User,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '@/store/auth'
import { Spinner } from '@/components/ui'

/** The sectors the product is built around, as the hero's industry chips. */
const SECTORS = [
  { label: 'Railway',   icon: TrainFront, color: '#34d3a6' },
  { label: 'Highway',   icon: Route,      color: '#2dd4bf' },
  { label: 'Buildings', icon: Building,   color: '#818cf8' },
  { label: 'Metro',     icon: TramFront,  color: '#22d3ee' },
]

const EASE = [0.22, 1, 0.36, 1] as const

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const { login, loading } = useAuth()
  const navigate = useNavigate()

  /* The ripple's origin, set from the press and read by the span below it. */
  const [ripple, setRipple] = useState<{ x: number; y: number; k: number } | null>(null)
  const rippleKey = useRef(0)

  /*
   * Respect the system setting. The aurora, the orbs, the card lift and the
   * ripple are all decoration; someone who has asked for less motion should
   * get the same page holding still rather than a different one.
   */
  const still = useReducedMotion()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const user = await login(username.trim(), password)
      toast.success(`Welcome back, ${user.full_name || user.username}`)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    }
  }

  function handleCtaPointer(e: PointerEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    rippleKey.current += 1
    setRipple({ x: e.clientX - r.left, y: e.clientY - r.top, k: rippleKey.current })
  }

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[3fr_2fr]">
      {/* ==================================================== hero (60%) === */}
      <section className="relative isolate overflow-hidden bg-sidebar text-white
                          px-6 py-14 sm:px-10 lg:px-14 xl:px-20
                          lg:min-h-screen lg:flex lg:flex-col lg:justify-center lg:gap-16">
        {/*
          The aurora. An oversized gradient whose *position* animates rather
          than its colour stops — that is a compositor-thread job, so the wash
          keeps moving smoothly while React renders the form beside it.
        */}
        <div
          aria-hidden
          className={`absolute inset-0 -z-10 bg-aurora
                      ${still ? '' : 'animate-aurora-drift'}`}
          style={{ backgroundSize: '160% 160%' }}
        />

        {/* Glowing orbs, drifting out of phase so no two look synchronised. */}
        <div
          aria-hidden
          className={`absolute -top-28 -left-24 w-[26rem] h-[26rem] -z-10
                      rounded-full bg-[#00A86B]/25 blur-3xl
                      ${still ? '' : 'animate-float'}`}
        />
        <div
          aria-hidden
          className={`absolute top-1/3 -right-28 w-[30rem] h-[30rem] -z-10
                      rounded-full bg-[#0EA5E9]/20 blur-3xl
                      ${still ? '' : 'animate-float'}`}
          style={{ animationDelay: '-7s', animationDuration: '22s' }}
        />
        <div
          aria-hidden
          className={`absolute -bottom-32 left-1/4 w-[24rem] h-[24rem] -z-10
                      rounded-full bg-[#14B8A6]/20 blur-3xl
                      ${still ? '' : 'animate-float'}`}
          style={{ animationDelay: '-13s', animationDuration: '26s' }}
        />

        {/*
          Noise. Inline SVG turbulence at low opacity: it breaks up the banding
          that large blurred gradients show on 8-bit displays, which is most of
          what separates a rendered gradient from a photographed one.
        */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-[0.15] mix-blend-overlay"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")",
          }}
        />

        {/* A faint engineering grid — the abstract pattern, kept on theme. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px),'
              + 'linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse at 50% 40%, #000 20%, transparent 75%)',
            WebkitMaskImage:
              'radial-gradient(ellipse at 50% 40%, #000 20%, transparent 75%)',
          }}
        />

        {/* ----------------------------------------------------- brand mark */}
        <motion.div
          initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="flex items-center gap-3"
        >
          <div className="relative">
            <div className="absolute inset-0 rounded-2xl bg-cta blur-lg opacity-70" />
            <div className="relative w-11 h-11 rounded-2xl bg-cta grid place-items-center
                            font-bold text-lg ring-1 ring-inset ring-white/20">
              CM
            </div>
          </div>
          <span className="font-semibold text-lg tracking-tight">
            Contract Management
          </span>
        </motion.div>

        {/* -------------------------------------------------------- headline */}
        <motion.div
          initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08, ease: EASE }}
          className="max-w-2xl mt-14 lg:mt-0"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full
                           bg-white/[0.08] backdrop-blur-sm
                           ring-1 ring-inset ring-white/[0.14]
                           text-2xs font-semibold uppercase tracking-[0.1em]
                           text-emerald-200">
            <Sparkles className="w-3 h-3" /> Built for Civil Infrastructure
          </span>

          <h1 className="mt-7 text-4xl sm:text-5xl xl:text-[3.5rem] font-semibold
                         leading-[1.06] tracking-[-0.025em]">
            <span className="block">
              Manage{' '}
              <span className="bg-gradient-to-r from-[#34d3a6] via-[#2dd4bf] to-[#22d3ee]
                               bg-clip-text text-transparent">
                Contracts.
              </span>
            </span>
            <span className="block mt-1">
              Track{' '}
              <span className="bg-gradient-to-r from-[#2dd4bf] via-[#22d3ee] to-[#60a5fa]
                               bg-clip-text text-transparent">
                Progress.
              </span>
            </span>
            <span className="block mt-1">
              Deliver{' '}
              <span className="bg-gradient-to-r from-[#22d3ee] via-[#60a5fa] to-[#818cf8]
                               bg-clip-text text-transparent">
                Projects.
              </span>
            </span>
          </h1>

          <p className="mt-7 text-base text-onDark-muted leading-relaxed max-w-lg">
            Project contracts, LOA and agreement documents, reference drawings and
            every letter exchanged with the Authority — organised per project,
            searchable by meaning, and drafted with AI.
          </p>

          {/* ------------------------------------------------ industry chips */}
          <div className="mt-9 flex gap-2.5 flex-wrap">
            {SECTORS.map((s, i) => (
              <motion.span
                key={s.label}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.24 + i * 0.06, ease: EASE }}
                whileHover={still ? undefined : { y: -3 }}
                className="group inline-flex items-center gap-2.5 pl-3 pr-4 h-11
                           rounded-2xl bg-white/[0.07] backdrop-blur-md
                           ring-1 ring-inset ring-white/[0.12]
                           text-sm font-medium text-white/90
                           transition-colors hover:bg-white/[0.12] cursor-default"
              >
                <span
                  className="w-7 h-7 rounded-xl grid place-items-center shrink-0
                             transition-transform duration-200
                             group-hover:scale-110"
                  style={{
                    backgroundColor: `${s.color}22`,
                    color: s.color,
                    boxShadow: `inset 0 0 0 1px ${s.color}33`,
                  }}
                >
                  <s.icon className="w-3.5 h-3.5" />
                </span>
                {s.label}
              </motion.span>
            ))}
          </div>
        </motion.div>

      </section>

      {/* ============================================== form panel (40%) === */}
      <section className="relative flex items-center justify-center
                          px-5 py-12 sm:px-8 lg:px-10 lg:min-h-screen">
        {/* A wash behind the card, so the panel is never flat white. */}
        <div aria-hidden className="absolute inset-0 bg-mesh opacity-50" />
        <div aria-hidden
             className="absolute top-1/4 -right-20 w-80 h-80 rounded-full
                        bg-[#14B8A6]/10 blur-3xl" />

        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.12, ease: EASE }}
          className="relative w-full max-w-[500px]"
        >
          {/* The mark, for the stacked layout where the hero sits above. */}
          <div className="lg:hidden flex items-center gap-3 mb-7">
            <div className="w-10 h-10 rounded-xl bg-cta grid place-items-center
                            text-white font-bold shadow-glow">
              CM
            </div>
            <span className="font-semibold text-lg tracking-tight">
              Contract Management
            </span>
          </div>

          {/*
            The glass card. Its border glow is a gradient ring drawn by a
            padded parent rather than a `border-image`, which cannot be
            rounded — the card sits inside it at a 1px inset.
          */}
          <motion.div
            whileHover={still ? undefined : { y: -4 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="relative rounded-[1.75rem] p-px
                       bg-gradient-to-b from-white/70 via-white/30 to-white/60
                       shadow-[0_24px_64px_-20px_rgb(15_23_42/0.22)]"
          >
            <div className="absolute -inset-3 -z-10 rounded-[2rem]
                            bg-gradient-to-br from-[#00A86B]/12 via-transparent
                            to-[#0EA5E9]/12 blur-2xl" />

            <div className="rounded-[1.7rem] bg-white/80 backdrop-blur-2xl
                            backdrop-saturate-150 px-7 py-8 sm:px-9">
              {/* ------------------------------------------------ card head */}
              <div className="flex items-start gap-4">
                <div className="relative shrink-0">
                  <div className="absolute inset-0 rounded-2xl bg-cta blur-md opacity-30" />
                  <div className="relative w-12 h-12 rounded-2xl bg-cta
                                  grid place-items-center text-white
                                  ring-1 ring-inset ring-white/20">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="min-w-0 pt-0.5">
                  <h2 className="text-2xl font-semibold text-ink tracking-tight">
                    Welcome back
                  </h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Access your contract workspace
                  </p>
                </div>
              </div>

              {/* --------------------------------------------------- inputs */}
              <form onSubmit={handleSubmit} className="mt-7 space-y-3.5">
                {/* Floating labels: the field name stays visible once something
                    has been typed, which a placeholder alone cannot do. */}
                <div className="float-field float-field-icon group">
                  <User className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2
                                   z-10 text-ink-subtle pointer-events-none
                                   transition-colors duration-200
                                   group-focus-within:text-brand-600" />
                  <input
                    id="username"
                    className="input !rounded-xl"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="you@company.com"
                    autoComplete="username"
                    required
                    data-autofocus
                  />
                  <label htmlFor="username" className="float-label">
                    Email or username
                  </label>
                </div>

                <div className="float-field float-field-icon group">
                  <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2
                                   z-10 text-ink-subtle pointer-events-none
                                   transition-colors duration-200
                                   group-focus-within:text-brand-600" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 p-2
                               rounded-lg text-ink-subtle hover:text-ink
                               hover:bg-slate-100 transition-colors"
                  >
                    {showPassword
                      ? <EyeOff className="w-4 h-4" />
                      : <Eye className="w-4 h-4" />}
                  </button>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input !pr-12 !rounded-xl"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    required
                  />
                  <label htmlFor="password" className="float-label">
                    Password
                  </label>
                </div>

                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, y: -4 }}
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: EASE }}
                      role="alert"
                      className="overflow-hidden"
                    >
                      <div className="flex items-start gap-2.5 rounded-xl bg-rose-50
                                      px-3.5 py-3 ring-1 ring-inset ring-rose-200">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-px" />
                        <p className="text-xs text-rose-700 font-medium">{error}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* ------------------------------------------------- the CTA */}
                <motion.button
                  type="submit"
                  disabled={loading}
                  onPointerDown={handleCtaPointer}
                  whileHover={still || loading ? undefined : { y: -2 }}
                  whileTap={still || loading ? undefined : { scale: 0.985 }}
                  transition={{ duration: 0.18, ease: EASE }}
                  className="group relative w-full !mt-5 h-12 overflow-hidden
                             rounded-xl bg-brand-700 bg-cta text-white text-base
                             font-semibold
                             inline-flex items-center justify-center gap-2
                             shadow-[inset_0_1px_0_0_rgb(255_255_255/0.22),0_8px_24px_-8px_rgb(0_118_75/0.6)]
                             transition-shadow duration-200
                             hover:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.28),0_14px_34px_-10px_rgb(0_118_75/0.75)]
                             disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {/*
                    A sheen that sweeps across on hover. It is a narrow band
                    parked off the left edge — `inset-0` here would make it a
                    full-bleed overlay, and since Tailwind's `transparent`
                    gradient stops are white at zero alpha, that washes the
                    whole button out rather than lighting a strip of it.
                  */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 -left-full w-1/2
                               bg-gradient-to-r from-transparent
                               via-white/30 to-transparent
                               transition-transform duration-700 ease-out
                               group-hover:translate-x-[300%]"
                  />

                  {/* The ripple, keyed so a second press restarts it. */}
                  {ripple && !still && (
                    <motion.span
                      key={ripple.k}
                      aria-hidden
                      initial={{ width: 0, height: 0, opacity: 0.35 }}
                      animate={{ width: 640, height: 640, opacity: 0 }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      onAnimationComplete={() => setRipple(null)}
                      className="absolute rounded-full bg-white
                                 pointer-events-none
                                 -translate-x-1/2 -translate-y-1/2"
                      style={{ left: ripple.x, top: ripple.y }}
                    />
                  )}

                  <span className="relative z-10 inline-flex items-center gap-2">
                    {loading && <Spinner className="w-4 h-4" />}
                    Sign In
                    {!loading && (
                      <ArrowRight className="w-4 h-4 transition-transform duration-200
                                             group-hover:translate-x-1" />
                    )}
                  </span>
                </motion.button>
              </form>

              <p className="mt-6 pt-5 border-t hairline border-t-[1px]
                            flex items-center gap-2 text-2xs text-ink-subtle">
                <Lock className="w-3 h-3 shrink-0" />
                Your session is scoped to the roles on your account.
              </p>
            </div>
          </motion.div>
        </motion.div>
      </section>
    </div>
  )
}
