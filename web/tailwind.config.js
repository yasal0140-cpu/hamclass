/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/lib/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--color-border))',
        input: 'hsl(var(--color-input))',
        ring: 'hsl(var(--color-focus))',
        background: 'hsl(var(--color-background))',
        foreground: 'hsl(var(--color-foreground))',
        primary: {
          DEFAULT: 'hsl(var(--color-primary))',
          foreground: 'hsl(var(--color-primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--color-secondary))',
          foreground: 'hsl(var(--color-secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--color-danger))',
          foreground: 'hsl(var(--color-danger-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--color-muted))',
          foreground: 'hsl(var(--color-muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--color-accent))',
          foreground: 'hsl(var(--color-accent-foreground))',
        },
        surface: 'hsl(var(--color-surface))',
        ink: 'hsl(var(--color-ink))',
        indigo: 'hsl(var(--color-indigo))',
        gold: 'hsl(var(--color-gold))',
        coral: 'hsl(var(--color-coral))',
        teal: 'hsl(var(--color-teal))',
        violet: 'hsl(var(--color-violet))',
        paper: 'hsl(var(--color-paper, var(--color-background)))',
        'indigo-tint': 'hsl(var(--color-indigo-tint))',
        'gold-tint': 'hsl(var(--color-gold-tint))',
        'neutral-chip': 'hsl(var(--color-neutral-chip))',
        'teal-tint': 'hsl(var(--color-teal-tint))',
        'gold-ink': 'hsl(var(--color-gold-ink))',
        'teal-dark': 'hsl(var(--color-teal-dark))',
        'indigo-dark': 'hsl(var(--color-indigo-dark))',
        'coral-dark': 'hsl(var(--color-coral))',
      },
      borderRadius: {
        card: 'var(--radius-card)',
        control: 'var(--radius-control)',
      },
      fontFamily: {
        body: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      minHeight: {
        '44': '2.75rem',
        '48': '3rem',
      },
    },
  },
  plugins: [],
};
