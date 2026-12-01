/** @type {import('tailwindcss').Config} */
export default {
  // relative: caminhos resolvidos a partir deste arquivo, não do diretório atual
  content: {
    relative: true,
    // Arquivos onde o Tailwind procura classes usadas
    files: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  },
  theme: {
    // Estende o tema padrão (não substitui)
    extend: {
      // Fonte principal: Inter, com alternativas do sistema
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        // Cor de ação principal — indigo. Usar `brand-*` em vez de `indigo-*`
        // para ações, links e estado ativo, assim a marca troca em um só lugar.
        brand: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
        },
      },
      // Sombras: card (sutil) e raised (elevada, para modais e toasts)
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04)',
        raised: '0 8px 24px -8px rgba(15, 23, 42, 0.18)',
      },
      // Entrada do toast: aparece subindo levemente
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      // Classe animate-toast-in usando o keyframe acima
      animation: {
        'toast-in': 'toast-in 180ms ease-out',
      },
    },
  },
  plugins: [],
}
