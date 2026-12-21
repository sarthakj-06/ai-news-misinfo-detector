/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        // Semantic assessment tokens (light + dark aware)
        supported: {
          DEFAULT: 'hsl(var(--supported))',
          bg: 'hsl(var(--supported-bg))',
          border: 'hsl(var(--supported-border))',
        },
        contradicted: {
          DEFAULT: 'hsl(var(--contradicted))',
          bg: 'hsl(var(--contradicted-bg))',
          border: 'hsl(var(--contradicted-border))',
        },
        partial: {
          DEFAULT: 'hsl(var(--partial))',
          bg: 'hsl(var(--partial-bg))',
          border: 'hsl(var(--partial-border))',
        },
        disputed: {
          DEFAULT: 'hsl(var(--disputed))',
          bg: 'hsl(var(--disputed-bg))',
          border: 'hsl(var(--disputed-border))',
        },
        insufficient: {
          DEFAULT: 'hsl(var(--insufficient))',
          bg: 'hsl(var(--insufficient-bg))',
          border: 'hsl(var(--insufficient-border))',
        },
        info: {
          DEFAULT: 'hsl(var(--info))',
          bg: 'hsl(var(--info-bg))',
          border: 'hsl(var(--info-border))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.04)',
        elevated: '0 8px 28px rgba(15, 23, 42, 0.08)',
      },
      maxWidth: {
        prose: '70ch',
      },
      animation: {
        'fade-in': 'fadeIn 0.18s ease-out',
        'slide-in-right': 'slideInRight 0.22s ease-out',
        'slide-in-left': 'slideInLeft 0.22s ease-out',
        'skeleton': 'skeleton 1.6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideInRight: {
          '0%': { transform: 'translateX(12px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideInLeft: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        skeleton: {
          '0%, 100%': { opacity: '0.9' },
          '50%': { opacity: '0.45' },
        },
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
