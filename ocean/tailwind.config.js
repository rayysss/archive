/** @type {import('tailwindcss').Config} */
export default {
  content: ['./views/**/*.ejs', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F4EC',
        surface: '#FFFFFF',
        line: '#E2E5DD',
        ink: '#123C45',
        action: { DEFAULT: '#0B7A74', hover: '#08605C', soft: '#E2F2EE' },
        aqua: { DEFAULT: '#2E8F86', soft: '#DDF0EA' },
        mist: '#5E7173',
        slate: { DEFAULT: '#52666C', deep: '#3C5157' },
        sand: '#F3E8D6',
        coral: { DEFAULT: '#C14226', hover: '#A6361F', soft: '#FBE9E2' },
        sun: '#F4B63F',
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
        card: '0 1px 2px rgba(18, 60, 69, 0.05), 0 8px 24px -18px rgba(18, 60, 69, 0.28)',
        lift: '0 18px 40px -24px rgba(18, 60, 69, 0.45)',
      },
      maxWidth: {
        content: '1120px',
      },
      animation: {
        rise: 'rise 0.35s ease-out both',
        fade: 'fade 0.25s ease-out both',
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
    },
  },
  plugins: [],
};