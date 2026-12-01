const path = require('path')

// Plugins do PostCSS usados pelo Vite ao processar o CSS
module.exports = {
  plugins: {
    // Caminho explícito: sem ele o Tailwind procura a config a partir do
    // diretório atual do processo e cai no tema padrão quando o Vite é
    // iniciado de outra pasta (ex.: raiz do monorepo).
    tailwindcss: { config: path.join(__dirname, 'tailwind.config.js') },
    // Adiciona prefixos de navegador automaticamente
    autoprefixer: {},
  },
}
