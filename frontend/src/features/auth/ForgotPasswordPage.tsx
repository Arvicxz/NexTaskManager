import { useState } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { Icon } from '../../components/ui/Icon'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'

const EmailSchema = z.string().email('Email inválido')

const backToLogin = (
  <Link to="/login" className={`${authLink} inline-flex items-center gap-1.5`}>
    <Icon name="arrowLeft" className="h-3.5 w-3.5" />
    Voltar para o login
  </Link>
)

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const parsed = EmailSchema.safeParse(email)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }

    try {
      setLoading(true)
      await api.post('/api/auth/forgot-password', { email: parsed.data })
      setSent(true)
    } catch (err: any) {
      setError(
        err.response?.status === 429
          ? 'Muitas tentativas. Tente novamente mais tarde.'
          : (err.response?.data?.message ?? 'Erro ao solicitar a recuperação')
      )
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthLayout title="Pedido registrado" footer={backToLogin}>
        <AuthAlert tone="success">
          Se o email estiver cadastrado, um administrador vai gerar um link de redefinição e entregar a
          você. Fale com ele para receber o link.
        </AuthAlert>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Recuperar senha"
      description="Informe seu email. Um administrador recebe o pedido e entrega a você um link para definir uma nova senha."
      footer={backToLogin}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error}
        />

        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Enviando…' : 'Solicitar recuperação'}
        </button>
      </form>
    </AuthLayout>
  )
}
