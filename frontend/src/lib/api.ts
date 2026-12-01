import axios from 'axios'

// Cliente HTTP único da aplicação, apontando para a API
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true, // envia cookie HttpOnly automaticamente
})

// Redireciona para /login em qualquer 401 (sessão expirada ou inválida)
api.interceptors.response.use(
  // Resposta ok: repassa sem mudar
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      // Evita loop infinito na própria rota de login
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }
    }
    // Repassa o erro para quem chamou tratar
    return Promise.reject(error)
  }
)

export default api
