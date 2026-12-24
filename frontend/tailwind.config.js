/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#101C2C',
        'navy-800': '#17283C',
        'navy-700': '#1E3450',
        primary: '#087F5B',
        'primary-dark': '#066A4B',
        secondary: '#20A779',
        surface: '#F5F8F6',
        ink: '#202B27',
        muted: '#5B6B66',
        line: '#DCE5E1',
      },
      fontFamily: {
        sans: ['Inter', 'IBM Plex Sans Arabic', 'system-ui', 'sans-serif'],
        arabic: ['IBM Plex Sans Arabic', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(16, 28, 44, 0.06), 0 1px 3px rgba(16, 28, 44, 0.04)' },
    },
  },
  plugins: [],
}
