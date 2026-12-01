/** @type {import('tailwindcss').Config} */

// HelioMind design tokens.
// Core palette (fixed): background #282C20, primary text #F4F4ED,
// secondary #DDE1D2, accent #D2FF00, primary button text #282C20.
// Everything else is derived from those five so the theme stays coherent.
const palette = {
  bg: '#282C20', // page background — dark olive-charcoal
  text: '#F4F4ED', // primary text — off-white
  secondary: '#DDE1D2', // secondary colour — pale sage
  accent: '#D2FF00', // accent — lime
  onAccent: '#282C20', // text on lime surfaces
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        helio: {
          ...palette,

          // Surfaces (small lightness steps off the background, no shadows needed)
          sidebar: '#22261B', // app chrome: sidebar + top bar
          card: '#2F3427', // raised surfaces: cards, panels
          'card-hover': '#363C2D',

          // Lines
          border: '#41473A', // subtle default border
          'border-strong': '#5A6150', // hover / emphasis border

          // Text tiers (all ≥ 5.5:1 on bg/card)
          muted: '#A9AE9C', // supporting text, labels

          // Semantic tones — muted, palette-harmonised. No blues or purples.
          positive: '#9CC28A', // success / surplus
          negative: '#E8907E', // error / deficit

          // Legacy aliases: existing pages reference these names.
          // They now resolve to the new palette so every page is re-themed
          // without page-level edits. Migrate to the new names in Part 2.
          amber: palette.accent,
          cyan: palette.secondary,
          emerald: '#9CC28A',
        },
      },
      fontFamily: {
        sans: [
          '"Mona Sans"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: {
        // ~10px everywhere `rounded-md` is used (buttons, inputs, cards, nav items)
        md: '10px',
        sm: '6px',
      },
      letterSpacing: {
        label: '0.08em',
      },
      boxShadow: {
        // Shadows are intentionally disabled in this design system.
        none: 'none',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};
