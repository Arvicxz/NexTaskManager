import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'
import type { User } from '@nextask/types'

// Regras de validação do formulário de login
const LoginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
})

// Erros por campo do formulário
type FormErrors = Partial<Record<'email' | 'password', string>>

/** Estado que outras telas passam ao redirecionar para o login. */
type LoginLocationState = { passwordReset?: boolean; message?: string } | null

/** Tela de login. */
export default function LoginPage() {
  const navigate = useNavigate()
  // Lê o estado enviado por quem redirecionou para cá
  const state = useLocation().state as LoginLocationState
  // Aviso de sucesso: senha redefinida ou mensagem recebida
  const notice = state?.passwordReset
    ? 'Senha alterada com sucesso. Entre com a nova senha.'
    : state?.message
  // Ação do store que guarda o usuário logado
  const setUser = useAuthStore((s) => s.setUser)

  // Valores dos campos
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Erros de validação por campo
  const [errors, setErrors] = useState<FormErrors>({})
  // Erro devolvido pela API
  const [serverError, setServerError] = useState('')
  // Indica envio em andamento
  const [loading, setLoading] = useState(false)

  // Valida e envia o login
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Validação client-side
    const parsed = LoginSchema.safeParse({ email, password })
    if (!parsed.success) {
      // Junta a mensagem de cada campo inválido
      const fieldErrors: FormErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof FormErrors
        fieldErrors[field] = issue.message
      }
      setErrors(fieldErrors)
      return
    }
    setErrors({})

    try {
      setLoading(true)
      // Faz login, salva o usuário e vai para a página inicial
      const res = await api.post<User>('/api/auth/login', parsed.data)
      setUser(res.data)
      navigate('/')
    } catch (err: any) {
      // Mostra a mensagem da API ou uma genérica
      setServerError(err.response?.data?.message ?? 'Erro ao fazer login')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Entrar"
      description="Acesse seus projetos, sprints e o quadro da equipe."
      footer={
        <p>
          Não tem conta?{' '}
          <Link to="/register" className={authLink}>
            Criar conta
          </Link>
        </p>
      }
    >
      {/* Formulário de login */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Aviso vindo de outra tela */}
        {notice && <AuthAlert tone="success">{notice}</AuthAlert>}

        {/* Campo de email */}
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        {/* Campo de senha com link de recuperação */}
        <AuthField
          id="password"
          label="Senha"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          labelAction={
            <Link to="/forgot-password" className={`${authLink} text-xs`}>
              Esqueci minha senha
            </Link>
          }
        />

        {/* Erro do servidor */}
        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        {/* Botão de envio (desativado enquanto carrega) */}
        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  )
}
