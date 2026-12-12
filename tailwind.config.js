/**
 * Design tokens — "Aurora", the 2026 identity for Contract Management.
 *
 * Everything visual in the app resolves through this file. The palette is a
 * teal→emerald primary over cool slate neutrals; nothing else is invented at
 * the component level. Scales are deliberately short: a small vocabulary used
 * consistently is what makes a product read as designed rather than assembled.
 */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /* Primary — teal / emerald. `brand` is kept as the name so the
           twelve thousand lines already referencing it inherit the new
           identity instead of needing a rename. */
        brand: {
          50:  '#ecfdf7', 100: '#d1fae9', 200: '#a7f3d6', 300: '#6ee7bf',
          400: '#34d3a6', 500: '#10b981', 600: '#059669', 700: '#047857',
          800: '#065f46', 900: '#064e3b', 950: '#022c22',
        },
        /* Secondary — the blue-green accent, for data and non-primary emphasis. */
        accent: {
          50:  '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9',
          400: '#22d3ee', 500: '#06b6d4', 600: '#0891b2', 700: '#0e7490',
          800: '#155e75', 900: '#164e63',
        },
        /* Surfaces. `canvas` is the app background, `surface` every card. */
        canvas:  '#f8fafc',
        surface: '#ffffff',
        ink: {
          DEFAULT: '#0f172a',   // text primary
          muted:   '#64748b',   // text secondary
          subtle:  '#94a3b8',   // tertiary / placeholder
        },
        /*
         * Text and hairlines for the dark green surfaces. Cool slate greys
         * turn faintly lilac against a green ground; these are the same
         * greys pulled a few degrees toward the surface's own hue, which is
         * what stops the sidebar looking like two themes at once.
         */
        onDark: {
          DEFAULT: '#f0fdf9',   // headings on the dark surface
          muted:   '#9cb8ae',   // secondary — 5.9:1 on #062b21
          subtle:  '#6b8a80',   // group labels, the quietest text
        },
        success: '#10b981',
        warning: '#f59e0b',
        danger:  '#ef4444',
        /* Sector identity, restated in the new palette's temperature. */
        /*
         * Sectors, harmonised. The old pink and magenta fought the green on
         * every screen they appeared together. These four walk the
         * green→teal→cyan→indigo arc: near enough to read as one system,
         * far enough apart to tell four things apart, and each clears 3:1
         * on white so it works as a dot, a bar and a ring.
         */
        sector: {
          railway: '#047857', highway: '#0d9488',
          metro:   '#0e7490', buildings: '#4338ca',
        },
      },

      fontFamily: {
        sans: ['Inter var', 'Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },

      /* Typography scale — each step carries its own leading and tracking, so
         a heading is one class rather than three. */
      fontSize: {
        '2xs':    ['0.6875rem', { lineHeight: '1rem',     letterSpacing: '0.01em' }],
        xs:       ['0.75rem',   { lineHeight: '1.125rem' }],
        sm:       ['0.8125rem', { lineHeight: '1.25rem'  }],
        base:     ['0.875rem',  { lineHeight: '1.375rem' }],
        lg:       ['1rem',      { lineHeight: '1.5rem'   }],
        xl:       ['1.125rem',  { lineHeight: '1.625rem', letterSpacing: '-0.011em' }],
        '2xl':    ['1.375rem',  { lineHeight: '1.875rem', letterSpacing: '-0.014em' }],
        '3xl':    ['1.75rem',   { lineHeight: '2.125rem', letterSpacing: '-0.019em' }],
        '4xl':    ['2.25rem',   { lineHeight: '2.5rem',   letterSpacing: '-0.022em' }],
        '5xl':    ['3rem',      { lineHeight: '3.25rem',  letterSpacing: '-0.026em' }],
      },

      /* Spacing — the 4px base extended with the wide steps the layout needs. */
      spacing: {
        4.5: '1.125rem', 13: '3.25rem', 15: '3.75rem',
        18: '4.5rem', 22: '5.5rem', 68: '17rem', 76: '19rem', 88: '22rem',
      },

      borderRadius: {
        sm: '0.375rem', DEFAULT: '0.5rem', md: '0.625rem',
        lg: '0.75rem', xl: '0.875rem', '2xl': '1rem', '3xl': '1.25rem',
      },

      /* Shadows are layered and tinted toward slate rather than pure black —
         that is the difference between "soft" and "smudged". */
      boxShadow: {
        xs:   '0 1px 2px 0 rgb(15 23 42 / 0.04)',
        sm:   '0 1px 2px -1px rgb(15 23 42 / 0.06), 0 1px 3px 0 rgb(15 23 42 / 0.05)',
        DEFAULT: '0 1px 3px 0 rgb(15 23 42 / 0.06), 0 4px 12px -2px rgb(15 23 42 / 0.05)',
        md:   '0 2px 4px -2px rgb(15 23 42 / 0.06), 0 8px 20px -4px rgb(15 23 42 / 0.08)',
        lg:   '0 4px 8px -4px rgb(15 23 42 / 0.06), 0 16px 32px -8px rgb(15 23 42 / 0.10)',
        xl:   '0 8px 16px -8px rgb(15 23 42 / 0.08), 0 28px 56px -12px rgb(15 23 42 / 0.14)',
        ring: '0 0 0 1px rgb(15 23 42 / 0.05)',
        /* The lift a card takes on hover, and the primary button's glow. */
        lift:  '0 6px 12px -6px rgb(15 23 42 / 0.10), 0 20px 40px -12px rgb(15 23 42 / 0.16)',
        glow:  '0 4px 14px -4px rgb(5 150 105 / 0.45)',
        inset: 'inset 0 1px 0 0 rgb(255 255 255 / 0.08)',
      },

      backgroundImage: {
        /* The stops are 700-level, not 500: white text on this gradient has to
           clear 4.5:1 at its lightest point, and #10b981 gave only 2.54. */
        'brand-gradient':  'linear-gradient(135deg, #047857 0%, #036949 55%, #0e7490 100%)',
        'brand-soft':      'linear-gradient(135deg, #ecfdf7 0%, #ecfeff 100%)',
        'surface-sheen':   'linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.6) 100%)',
        /* The dark surface is deep forest, not black. It is the same hue
           family as the primary, so the sidebar and the hero bands read as
           part of the brand rather than as a neutral chrome the brand was
           dropped onto. */
        'sidebar':         'linear-gradient(175deg, #062b21 0%, #04231b 55%, #052825 100%)',
        /* The login hero's aurora. Three coloured fields that drift over each
           other; the element animates `background-position`, so the wash
           moves without repainting a gradient every frame. */
        /* The brief's signature gradient: ink → deep teal → accent. Used for
           the dashboard hero and anywhere a surface should carry the brand
           rather than merely sit next to it. */
        'hero': 'linear-gradient(135deg, #0F172A 0%, #0B3B36 35%, #0F766E 70%, #14B8A6 100%)',
        'aurora': 'radial-gradient(at 18% 22%, rgb(0 168 107 / 0.55) 0px, transparent 52%), radial-gradient(at 82% 18%, rgb(14 165 233 / 0.42) 0px, transparent 48%), radial-gradient(at 62% 78%, rgb(20 184 166 / 0.45) 0px, transparent 50%), radial-gradient(at 28% 88%, rgb(0 168 107 / 0.32) 0px, transparent 45%)',
        /* The CTA. The brief's #00A86B -> #0EA5E9 gives white label text only
           2.8:1, so these are the same two hues taken darker: the gradient
           reads the same and the label clears AA at every stop. */
        'cta': 'linear-gradient(115deg, #00764b 0%, #066b78 52%, #0b6f9c 100%)',
        'mesh':            'radial-gradient(at 12% 8%, rgb(52 211 166 / 0.18) 0px, transparent 55%), radial-gradient(at 88% 4%, rgb(45 212 191 / 0.15) 0px, transparent 50%), radial-gradient(at 60% 95%, rgb(16 185 129 / 0.12) 0px, transparent 55%)',
      },

      transitionTimingFunction: {
        /* One easing for entrances, one for anything that springs back. */
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
        'in-out': 'cubic-bezier(0.65, 0, 0.35, 1)',
      },

      keyframes: {
        'fade-in':   { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-up':   { from: { opacity: '0', transform: 'translateY(6px)' },
                       to:   { opacity: '1', transform: 'translateY(0)' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' },
                            to:   { transform: 'translateX(0)' } },
        shimmer:     { '100%': { transform: 'translateX(100%)' } },
        /* The aurora drifts by moving an oversized background, which the
           compositor can do on its own thread. */
        'aurora-drift': {
          '0%, 100%': { backgroundPosition: '0% 50%, 100% 50%, 50% 100%, 0% 0%' },
          '50%':      { backgroundPosition: '100% 50%, 0% 50%, 50% 0%, 100% 100%' },
        },
        /* Orbs: a long, uneven float so no two ever look synchronised. */
        float: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '33%':      { transform: 'translate3d(24px,-32px,0) scale(1.06)' },
          '66%':      { transform: 'translate3d(-18px,20px,0) scale(0.96)' },
        },
        'pulse-ring': {
          '0%':   { boxShadow: '0 0 0 0 rgb(16 185 129 / 0.35)' },
          '70%':  { boxShadow: '0 0 0 6px rgb(16 185 129 / 0)' },
          '100%': { boxShadow: '0 0 0 0 rgb(16 185 129 / 0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-up': 'fade-up 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-in-right': 'slide-in-right 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        shimmer: 'shimmer 1.6s infinite',
        'aurora-drift': 'aurora-drift 24s ease-in-out infinite',
        float: 'float 18s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
      },

      zIndex: { drawer: '60', modal: '70', palette: '80', toast: '90' },
    },
  },
  plugins: [],
}
