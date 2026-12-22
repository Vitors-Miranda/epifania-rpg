/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Newsreader"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        parchment: {
          50: '#FAF8F3',
          100: '#F5F2EA',
          200: '#ECE7DC',
          300: '#DFD8C8',
          400: '#C8BFA9',
        },
        argus: {
          950: '#13211A',
          900: '#1B2E24',
          800: '#243C30',
          700: '#2F4E3E',
          600: '#416853',
          100: '#E8EFEA',
          50: '#F3F7F4',
        },
        brass: {
          600: '#9A6F26',
          500: '#B98732',
          450: '#D99B38',
          400: '#D4A853',
          100: '#F7EEDB',
        },
      },
    },
  },
  plugins: [],
};
