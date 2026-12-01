import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'

// Regras do cadastro: nome obrigatório, email válido, senha de 8 caracteres a 72 bytes
const RegisterSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres').refine((v) => new TextEncoder().encode(v).length <= 72, 'Senha deve ter no máximo 72 bytes'),
})

// Erros por campo do formulário
type FormErrors = Partial<Record<'name' | 'email' | 'password', string>>

/** Tela de criação de conta. */
export default function RegisterPage() {
  const navigate = useNavigate()

  // Valores dos campos
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Erros de validação por campo
  const [errors, setErrors] = useState<FormErrors>({})
  // Erro devolvido pela API
  const [serverError, setServerError] = useState('')
  // Indica envio em andamento
  const [loading, setLoading] = useState(false)

  // Valida e envia o cadastro
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Validação client-side
    const parsed = RegisterSchema.safeParse({ name, email, password })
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
      // Cria a conta e volta ao login com aviso de sucesso
      await api.post('/api/auth/register', parsed.data)
      navigate('/login', { state: { message: 'Conta criada com sucesso! Faça login.' } })
    } catch (err: any) {
      // Mostra a mensagem da API ou uma genérica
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
      {/* Formulário de cadastro */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Campo de nome */}
        <AuthField
          id="name"
          label="Nome"
          autoComplete="name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />

        {/* Campo de email */}
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        {/* Campo de senha */}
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

        {/* Erro do servidor */}
        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        {/* Botão de envio (desativado enquanto carrega) */}
        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>
    </AuthLayout>
  )
}
