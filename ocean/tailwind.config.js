/** @type {import('tailwindcss').Config} */
export default {
  content: ['./views/**/*.ejs', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F6F2',
        surface: '#FFFFFF',
        line: '#E4E7E7',
        ink: '#25535E',
        action: { DEFAULT: '#0B7A85', hover: '#08616A', soft: '#E6F2F3' },
        aqua: { DEFAULT: '#4E949A', soft: '#EDF6F6' },
        mist: '#AEB6B8',
        slate: { DEFAULT: '#5A6B70', deep: '#334A50' },
        lavender: '#A9A4B0',
        blush: { DEFAULT: '#D3B1B0', soft: '#F8EFEE' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        ui: ['Inter', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        xl: '16px',
        '2xl': '20px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(37, 83, 94, 0.04), 0 8px 24px -18px rgba(37, 83, 94, 0.25)',
        lift: '0 18px 40px -24px rgba(37, 83, 94, 0.45)',
      },
      maxWidth: {
        content: '1120px',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fade: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        rise: 'rise 0.35s ease-out both',
        fade: 'fade 0.25s ease-out both',
      },
    },
  },
  plugins: [],
};