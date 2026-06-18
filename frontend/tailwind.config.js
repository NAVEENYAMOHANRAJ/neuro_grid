/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'war-bg': '#0a0a0a',
        'panel': '#111111',
        'carbon-light': '#1a1a2e',
        'matrix-green': '#00ff66',
        'alert-orange': '#fb923c',
        'trust-ink': '#07130b',
        'electric-blue': '#38bdf8',
      },
      backgroundImage: {
        'matrix-grid': `
          radial-gradient(circle at 20% 10%, rgba(0,255,102,0.08), transparent 40%),
          radial-gradient(circle at 80% 30%, rgba(251,146,60,0.06), transparent 45%),
          repeating-linear-gradient(90deg, rgba(255,255,255,0.02) 0, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 22px),
          repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 22px)
        `,
      },
      boxShadow: {
        'matrix-glow': '0 0 24px rgba(0, 255, 102, 0.22)',
        'orange-alert': '0 0 20px rgba(251, 146, 60, 0.35)',
        'chain-broken': '0 0 30px rgba(239, 68, 68, 0.6)',
        'electric-glow': '0 0 20px rgba(56, 189, 248, 0.35)',
      },
    },
  },
  plugins: [],
}
