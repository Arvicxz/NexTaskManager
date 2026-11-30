import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'

const RegisterSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres').refine((v) => new TextEncoder().encode(v).length <= 72, 'Senha deve ter no máximo 72 bytes'),
})

type FormErrors = Partial<Record<'name' | 'email' | 'password', string>>

export default function RegisterPage() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Validação client-side
    const parsed = RegisterSchema.safeParse({ name, email, password })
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
      await api.post('/api/auth/register', parsed.data)
      navigate('/login', { state: { message: 'Conta criada com sucesso! Faça login.' } })
    } catch (err: any) {
      setServerError(err.response?.data?.message ?? 'Erro ao criar conta')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Criar conta"
      description="Crie sua conta para acompanhar os projetos e as sprints da sua equipe."
      footer={
        <p>
          Já tem conta?{' '}
          <Link to="/login" className={authLink}>
            Entrar
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthField
          id="name"
          label="Nome"
          autoComplete="name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />

        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        <AuthField
          id="password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="Mínimo de 8 caracteres."
        />

        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>
    </AuthLayout>
  )
}
