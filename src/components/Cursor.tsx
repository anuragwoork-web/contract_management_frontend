import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'

/**
 * The cursor.
 *
 * A drawn pointer replaces the system arrow: a rounded triangular blade with
 * an emerald gradient, trailed by a soft halo that lags a beat behind it. The
 * shape is deliberately quiet — it reads as a considered pointer rather than
 * an effect, which is the difference between this and a gaming cursor.
 *
 * Three rules it follows throughout:
 *
 *  - It replaces the system arrow rather than trailing it, so the native
 *    cursor is hidden everywhere. Two exceptions remain, both cases where the
 *    native cursor draws something this one cannot: a text field's caret,
 *    which marks the insertion point between two characters, and the
 *    scrollbar, which is browser chrome rather than page content.
 *  - Position is written to motion values, not React state. State would
 *    re-render the tree on every mousemove; motion values drive `transform`
 *    straight from the compositor, which is what keeps this smooth.
 *  - It is decoration. Touch devices, coarse pointers and anyone who has asked
 *    for reduced motion get nothing at all, and no behaviour depends on it.
 */

/** What the pointer is currently over. */
type CursorState =
  | 'default'
  | 'button'    // scales up, glow strengthens
  | 'card'      // gains an outer ring
  | 'kpi'       // brighter glow, and the card tilts
  | 'link'
  | 'text'      // becomes a caret
  | 'nav'       // trailing highlight
  | 'disabled'

const ACCENT = '#10b981'
const ACCENT_2 = '#14b8a6'
const DARK = '#064e3b'

/** Per-state geometry. `scale` drives the blade, `ring` the outer circle. */
const STATES = {
  default:  { scale: 1,    ring: 0,  glow: 0.35, halo: 26 },
  button:   { scale: 1.15, ring: 0,  glow: 0.75, halo: 40 },
  card:     { scale: 1.1,  ring: 40, glow: 0.6,  halo: 42 },
  kpi:      { scale: 1.15, ring: 44, glow: 0.95, halo: 52 },
  link:     { scale: 1.12, ring: 0,  glow: 0.65, halo: 34 },
  text:     { scale: 0,    ring: 0,  glow: 0,    halo: 0  },
  nav:      { scale: 1.08, ring: 0,  glow: 0.7,  halo: 46 },
  disabled: { scale: 0.85, ring: 0,  glow: 0.12, halo: 18 },
} as const satisfies Record<
  CursorState, { scale: number; ring: number; glow: number; halo: number }
>

const EASE_OUT = [0.22, 1, 0.36, 1] as const

/*
 * State changes ride a spring rather than a fixed duration. A tween takes its
 * full time however far it has to travel, so a small change and a large one
 * feel equally deliberate — which is what makes a duration-driven cursor feel
 * mechanical. A spring responds to the actual distance, and settles in the
 * 150–250ms range the interaction spec asks for.
 */
const TRANSITION = {
  type: 'spring', stiffness: 520, damping: 34, mass: 0.5, restDelta: 0.5,
} as const

/* The blade's own scale: a touch snappier, since it is the thing being aimed. */
const BLADE_TRANSITION = {
  type: 'spring', stiffness: 640, damping: 32, mass: 0.42, restDelta: 0.5,
} as const

export default function Cursor() {
  const still = useReducedMotion()

  /*
   * Whether this pointer is worth decorating. A touch screen has no hover, and
   * a stylus or a TV remote reports as coarse — drawing a pointer for any of
   * them is noise. Kept in state, since the answer changes when a tablet
   * gains a trackpad.
   */
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)')
    const apply = () => setEnabled(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  const [state, setState] = useState<CursorState>('default')
  const [visible, setVisible] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [caretHeight, setCaretHeight] = useState(18)
  /* Click ripples, keyed so overlapping clicks each animate. */
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([])

  /*
   * Mirrors `visible` for the move handler, which must not re-subscribe every
   * time it flips — reading state there would put it in the dep array and
   * tear down every listener on the first mouse move.
   */
  const visibleRef = useRef(false)
  const rippleId = useRef(0)
  /* The field whose font size the caret was last measured against. */
  const measured = useRef<HTMLElement | null>(null)
  /* Throttles the hit-testing below to roughly one frame. */
  const lastResolve = useRef(0)
  /* The hovered tile's box, measured once on entry (see the tilt below). */
  const tileBox = useRef<
    { cx: number; cy: number; hw: number; hh: number } | null
  >(null)

  /* Raw pointer position, written straight to motion values. */
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)

  /*
   * The blade. Loose enough to glide rather than snap: at very high stiffness
   * a spring resolves within a frame or two, which is mathematically "fast"
   * but reads as the pointer being welded to the mouse — there is no motion
   * to feel. Around 700 it lags perhaps two frames on a fast flick, which is
   * the range where movement registers as smooth rather than absent.
   *
   * `restDelta` matters as much as the stiffness: Framer's default settles at
   * 0.01px, so the spring keeps ticking long after the difference is
   * invisible. A half-pixel threshold ends the animation when it actually
   * looks finished and frees the frame.
   */
  const BLADE = { stiffness: 700, damping: 40, mass: 0.42, restDelta: 0.5 }
  const bladeX = useSpring(x, BLADE)
  const bladeY = useSpring(y, BLADE)

  /* The halo and ring: softer still, so they arrive a clear beat later. */
  const HALO = { stiffness: 170, damping: 22, mass: 0.7, restDelta: 0.5 }
  const haloX = useSpring(x, HALO)
  const haloY = useSpring(y, HALO)

  /* The element currently tilted or lifted, so it can be released cleanly. */
  const hovered = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!enabled || still) return

    /** Undoes whatever transform the hover effect applied. */
    function release() {
      const el = hovered.current
      if (!el) return
      /* Ease back to flat rather than snapping, then drop the inline styles
         entirely once it has settled — leaving them on the element would
         override the stylesheet's own hover rules next time. */
      el.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
      el.style.transform = ''
      window.setTimeout(() => {
        if (hovered.current !== el) el.style.transition = ''
      }, 220)
      hovered.current = null
      tileBox.current = null
    }

    /**
     * Reads the state from whatever is under the pointer.
     *
     * `closest()` walks up from the deepest element, so a click on the icon
     * inside a button still resolves to the button — which is why this needs
     * no changes to the two hundred call sites across the app.
     */
    function resolve(target: Element | null): {
      state: CursorState; el: HTMLElement | null
    } {
      if (!target) return { state: 'default', el: null }

      const el = target.closest<HTMLElement>(
        'a, button, input, textarea, select, label, [role="button"], [role="tab"],'
        + ' [contenteditable="true"], .nav-item, .card-interactive, [data-cursor]',
      )
      if (!el) return { state: 'default', el: null }

      /* An explicit opt-out or override always wins. */
      const explicit = el.dataset.cursor
      if (explicit === 'none') return { state: 'default', el: null }
      if (explicit) return { state: explicit as CursorState, el }

      const tag = el.tagName.toLowerCase()

      /* A disabled control should look unavailable, not inviting. */
      if ('disabled' in el && (el as HTMLButtonElement).disabled) {
        return { state: 'disabled', el: null }
      }

      /* Text entry, but not the buttons that `input` also covers. */
      if (tag === 'textarea' || el.isContentEditable) return { state: 'text', el }
      if (tag === 'input') {
        const t = (el as HTMLInputElement).type
        const typing = ['text', 'email', 'password', 'search', 'url', 'tel',
                        'number', 'date', 'datetime-local', 'month', 'time',
                        'week', ''].includes(t)
        return typing ? { state: 'text', el } : { state: 'button', el }
      }

      if (el.classList.contains('nav-item')) return { state: 'nav', el }
      if (el.classList.contains('card-interactive')) {
        /* A KPI tile is a card that also tilts; it marks itself. */
        return { state: el.dataset.kpi !== undefined ? 'kpi' : 'card', el }
      }
      if (tag === 'a') return { state: 'link', el }
      if (tag === 'select' || tag === 'label') return { state: 'button', el }

      return { state: 'button', el }
    }

    function onMove(e: MouseEvent) {
      /* Position always updates: this is the part that must never lag. */
      x.set(e.clientX)
      y.set(e.clientY)
      if (!visibleRef.current) { visibleRef.current = true; setVisible(true) }

      /*
       * Everything below walks the DOM and can touch React state, so it runs
       * at most once a frame. A mouse can fire well over 120 move events a
       * second on a high-polling device, and `closest()` on each of them was
       * work the pointer position never needed.
       */
      const now = performance.now()
      if (now - lastResolve.current < 16) return
      lastResolve.current = now

      const { state: next, el } = resolve(e.target as Element)
      setState((prev) => (prev === next ? prev : next))

      /*
       * Size the caret to the field — but only when the field changes, not on
       * every move within it. `getComputedStyle` forces a style recalculation,
       * and calling it plus a setState on each mousemove was the single
       * biggest source of jitter here.
       */
      if (next === 'text' && el && el !== measured.current) {
        measured.current = el
        const fs = parseFloat(getComputedStyle(el).fontSize) || 14
        setCaretHeight(Math.round(fs * 1.35))
      } else if (next !== 'text') {
        measured.current = null
      }

      /*
       * The KPI tilt. Capped at 3 degrees and driven by how far the pointer
       * sits from the tile's centre, so the card leans toward it.
       *
       * Elements Framer Motion is already animating are skipped: it writes
       * `transform` on them every frame from its own state, and setting the
       * same property here means the two take turns winning and the card
       * flickers.
       */
      /*
       * An element Framer Motion is already animating writes `transform` from
       * its own state every frame; setting the same property here means the
       * two take turns winning and the card flickers. The tile we are already
       * tilting is excluded from that test — otherwise our own transform
       * would match on the very next move and freeze the tilt after one frame.
       */
      const framerOwned = !!el
        && el !== hovered.current
        && !!el.getAttribute('style')?.includes('transform')

      if (next === 'kpi' && el && !framerOwned) {
        /*
         * The tile's box is measured once, on entry, and cached.
         *
         * Re-measuring each frame is wrong twice over: `getBoundingClientRect`
         * forces a synchronous layout, and on an element that is already
         * rotated it returns the *rotated* bounding box — so the centre it
         * reports shifts as the tilt grows, feeding back into the next
         * calculation and making the card wobble instead of settle.
         */
        if (hovered.current !== el) {
          release()
          hovered.current = el
          const r = el.getBoundingClientRect()
          tileBox.current = {
            cx: r.left + r.width / 2, cy: r.top + r.height / 2,
            hw: r.width / 2, hh: r.height / 2,
          }
          /*
           * A short transition on entry, so the tile eases into its first
           * tilt rather than jumping to it. It is cleared on the next frame:
           * left in place, a 200ms transition on a value being rewritten
           * every 16ms means the card is always chasing a target it never
           * reaches, which is exactly the lag that reads as unresponsive.
           */
          el.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
          window.setTimeout(() => {
            if (hovered.current === el) el.style.transition = ''
          }, 200)
        }

        const box = tileBox.current
        if (box) {
          /* -1..1 across each axis, from the centre. */
          const clamp = (v: number) => Math.max(-1, Math.min(1, v))
          const px = clamp((e.clientX - box.cx) / box.hw)
          const py = clamp((e.clientY - box.cy) / box.hh)

          /* Y leads the X rotation: pushing the pointer up tips the top away. */
          el.style.transform =
            `perspective(900px) rotateX(${(-py * 3).toFixed(2)}deg)`
            + ` rotateY(${(px * 3).toFixed(2)}deg)`
            + ' translateY(-4px)'
        }
      } else if (hovered.current && hovered.current !== el) {
        release()
      }
    }

    function onDown(e: MouseEvent) {
      setPressed(true)
      /* The ripple is drawn at the cursor, so it needs the page position. */
      rippleId.current += 1
      const id = rippleId.current
      setRipples((r) => [...r, { id, x: e.clientX, y: e.clientY }])
      window.setTimeout(
        () => setRipples((r) => r.filter((v) => v.id !== id)), 520,
      )
    }

    const onLeave = () => {
      visibleRef.current = false; setVisible(false); release()
    }
    const onEnter = () => { visibleRef.current = true; setVisible(true) }
    const onUp = () => setPressed(false)

    window.addEventListener('mousemove', onMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)
    document.addEventListener('mouseenter', onEnter)
    window.addEventListener('mousedown', onDown, { passive: true })
    window.addEventListener('mouseup', onUp, { passive: true })
    window.addEventListener('blur', onLeave)

    return () => {
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseleave', onLeave)
      document.removeEventListener('mouseenter', onEnter)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('blur', onLeave)
      release()
    }
  }, [enabled, still, x, y])

  /*
   * Hide the native arrow only where ours is drawn.
   */
  useEffect(() => {
    if (!enabled || still) return
    const id = 'cursor-native-hide'
    if (document.getElementById(id)) return

    const style = document.createElement('style')
    style.id = id
    style.textContent = [
      /* Ours replaces the system arrow rather than accompanying it, so the
         native one goes everywhere. The `*` is needed alongside `html`
         because any element setting its own cursor (a button's `pointer`, a
         disabled control's `not-allowed`) would otherwise override the
         inherited `none` and bring the arrow back over exactly the controls
         this cursor is meant to decorate. */
      'html, body, * { cursor: none !important; }',
      /* The exceptions, all cases where the native cursor draws something
         this one cannot. A text field's caret marks the insertion point
         between two characters; the scrollbar is browser chrome rather than
         page content, and ours is not drawn over it. */
      'input, textarea, [contenteditable="true"] { cursor: text !important; }',
      '::-webkit-scrollbar, ::-webkit-scrollbar-thumb,',
      '::-webkit-scrollbar-track { cursor: auto !important; }',
      /* An explicit opt-out, for anything that needs the real thing back. */
      '[data-cursor="none"], [data-cursor="none"] * { cursor: auto !important; }',
    ].join('\n')
    document.head.appendChild(style)
    return () => { document.getElementById(id)?.remove() }
  }, [enabled, still])

  /* Decoration only: no pointer, no motion preference, nothing rendered. */
  if (!enabled || still) return null

  const s = STATES[state]
  const isText = state === 'text'

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[9999]
                                overflow-hidden">
      {/* ------------------------------------------------------------ halo */}
      {/* Trails the blade. This is what gives the pointer weight — and on the
          sidebar it is the soft highlight that follows the nav item. */}
      <motion.div
        className="absolute top-0 left-0 rounded-full blur-xl"
        style={{
          x: haloX, y: haloY,
          translateX: '-50%', translateY: '-50%',
          background:
            `radial-gradient(circle, rgba(16,185,129,0.25) 0%,`
            + ` rgba(20,184,166,0.12) 55%, transparent 72%)`,
        }}
        animate={{
          width: s.halo * 2,
          height: s.halo * 2,
          opacity: visible ? s.glow : 0,
        }}
        transition={TRANSITION}
      />

      {/* ------------------------------------------------------ outer ring */}
      {/* Cards get a thin gradient circle around the blade. */}
      <motion.div
        className="absolute top-0 left-0 rounded-full"
        style={{
          x: haloX, y: haloY,
          translateX: '-50%', translateY: '-50%',
          background: `conic-gradient(from 140deg, ${ACCENT}, ${ACCENT_2}, ${ACCENT})`,
          /* A conic fill masked to a 1.5px band: a border cannot hold a
             gradient. */
          WebkitMask:
            'radial-gradient(farthest-side, transparent calc(100% - 1.5px),'
            + ' #000 calc(100% - 1.5px))',
          mask:
            'radial-gradient(farthest-side, transparent calc(100% - 1.5px),'
            + ' #000 calc(100% - 1.5px))',
        }}
        animate={{
          width: s.ring,
          height: s.ring,
          opacity: visible && s.ring > 0 ? 0.55 : 0,
          scale: pressed ? 0.9 : 1,
        }}
        transition={TRANSITION}
      />

      {/* ------------------------------------------------------- the blade */}
      {/*
        The pointer itself. Drawn from the tip so the hotspot sits exactly on
        the true pointer position — a shape centred on its own box would click
        several pixels away from where it looks like it is pointing.
      */}
      <motion.div
        className="absolute top-0 left-0 origin-top-left"
        style={{ x: bladeX, y: bladeY }}
        animate={{
          scale: (pressed ? s.scale * 0.88 : s.scale),
          opacity: visible && !isText ? 1 : 0,
        }}
        transition={BLADE_TRANSITION}
      >
        <svg width="26" height="30" viewBox="0 0 26 30" fill="none"
             style={{ filter: 'drop-shadow(0 2px 4px rgba(6,78,59,0.28))' }}>
          <defs>
            <linearGradient id="cur-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={ACCENT} />
              <stop offset="55%" stopColor={ACCENT_2} />
              <stop offset="100%" stopColor={DARK} />
            </linearGradient>
            {/* A sheen down the leading edge, which is what makes the shape
                read as a solid object rather than a flat triangle. */}
            <linearGradient id="cur-sheen" x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="60%" stopColor="#fff" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/*
            A rounded triangular blade. The tip is at 1,1; the trailing edge
            curves back in rather than closing to a hard point, which is what
            keeps it from reading as a paper aeroplane.
          */}
          <path
            d="M1.6 1.2 L19.2 16.1 Q20.2 17 19.1 17.6 L12.4 18.4
               Q11.4 18.6 10.9 19.5 L7.2 26.3 Q6.5 27.5 5.8 26.2
               L1.0 3.2 Q0.7 1.0 1.6 1.2 Z"
            fill="url(#cur-fill)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M1.6 1.2 L19.2 16.1 Q20.2 17 19.1 17.6 L12.4 18.4
               Q11.4 18.6 10.9 19.5 L7.2 26.3 Q6.5 27.5 5.8 26.2
               L1.0 3.2 Q0.7 1.0 1.6 1.2 Z"
            fill="url(#cur-sheen)"
          />
        </svg>
      </motion.div>

      {/* ----------------------------------------------- caret, for inputs */}
      <motion.div
        className="absolute top-0 left-0 rounded-full"
        style={{
          x: bladeX, y: bladeY,
          translateX: '-50%', translateY: '-50%',
          background: `linear-gradient(180deg, ${ACCENT}, ${ACCENT_2})`,
          boxShadow: '0 0 8px rgba(16,185,129,0.4)',
        }}
        animate={{
          width: isText ? 2 : 0,
          height: isText ? caretHeight : 0,
          opacity: isText && visible ? 0.9 : 0,
        }}
        transition={TRANSITION}
      />

      {/* ------------------------------------------------------- ripples */}
      {ripples.map((r) => (
        <motion.span
          key={r.id}
          className="absolute rounded-full"
          style={{
            left: r.x, top: r.y,
            translateX: '-50%', translateY: '-50%',
            border: `1.5px solid ${ACCENT}`,
          }}
          initial={{ width: 8, height: 8, opacity: 0.5 }}
          animate={{ width: 46, height: 46, opacity: 0 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
        />
      ))}
    </div>
  )
}
