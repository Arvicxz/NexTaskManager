import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'
import type { User } from '@nextask/types'

const LoginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
})

type FormErrors = Partial<Record<'email' | 'password', string>>

/** Estado que outras telas passam ao redirecionar para o login. */
type LoginLocationState = { passwordReset?: boolean; message?: string } | null

export default function LoginPage() {
  const navigate = useNavigate()
  const state = useLocation().state as LoginLocationState
  const notice = state?.passwordReset
    ? 'Senha alterada com sucesso. Entre com a nova senha.'
    : state?.message
  const setUser = useAuthStore((s) => s.setUser)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Validação client-side
    const parsed = LoginSchema.safeParse({ email, password })
    if (!parsed.success) {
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
      const res = await api.post<User>('/api/auth/login', parsed.data)
      setUser(res.data)
      navigate('/')
    } catch (err: any) {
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
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {notice && <AuthAlert tone="success">{notice}</AuthAlert>}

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

        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  )
}
