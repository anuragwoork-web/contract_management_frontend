/**
 * The product's motion vocabulary.
 *
 * Four variants, shared by everything that animates. Defining them once is
 * what keeps a drawer, a modal and a row entrance feeling like one product —
 * and it keeps the durations honest: nothing here is longer than 300ms,
 * because past that an interface stops feeling fast.
 */
import type { Transition, Variants } from 'framer-motion'

/** Entrances and exits. Matches the `ease-out` curve in the Tailwind config. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** Panels that slide: enough spring to feel physical, not enough to wobble. */
export const SPRING: Transition = {
  type: 'spring', stiffness: 380, damping: 34, mass: 0.9,
}

export const FADE: Variants = {
  hidden:  { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2, ease: EASE_OUT } },
  exit:    { opacity: 0, transition: { duration: 0.15 } },
}

/** The default page and card entrance. */
export const FADE_UP: Variants = {
  hidden:  { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } },
  exit:    { opacity: 0, y: -4, transition: { duration: 0.15, ease: EASE_OUT } },
}

/**
 * A list whose children arrive in sequence. The stagger is short on purpose:
 * long enough to read as deliberate, short enough that a twenty-row table is
 * fully present before anyone could have reached for it.
 */
export const STAGGER: Variants = {
  hidden:  {},
  visible: { transition: { staggerChildren: 0.035, delayChildren: 0.04 } },
}

export const STAGGER_ITEM: Variants = {
  hidden:  { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT } },
}

/** Modals: a touch of scale so they arrive from the viewer's depth. */
export const POP: Variants = {
  hidden:  { opacity: 0, scale: 0.97, y: 6 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } },
  exit:    { opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.13 } },
}

/** Menus and popovers, anchored to the control that opened them. */
export const POPOVER: Variants = {
  hidden:  { opacity: 0, scale: 0.96, y: -4 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.15, ease: EASE_OUT } },
  exit:    { opacity: 0, scale: 0.98, y: -2, transition: { duration: 0.1 } },
}
