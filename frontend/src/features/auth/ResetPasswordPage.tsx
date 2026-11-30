import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'

const ResetSchema = z
  .object({
    password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres').refine((v) => new TextEncoder().encode(v).length <= 72, 'Senha deve ter no máximo 72 bytes'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'As senhas não conferem',
    path: ['confirm'],
  })

type FormErrors = Partial<Record<'password' | 'confirm', string>>

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Guarda o token em estado e o remove da URL (evita vazar em histórico/Referer)
  const [token] = useState(() => params.get('token') ?? '')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (params.has('token')) navigate('/reset-password', { replace: true })
  }, [params, navigate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    const parsed = ResetSchema.safeParse({ password, confirm })
    if (!parsed.success) {
      const fieldErrors: FormErrors = {}
      for (const issue of parsed.error.issues) {
        fieldErrors[issue.path[0] as keyof FormErrors] = issue.message
      }
      setErrors(fieldErrors)
      return
    }
    setErrors({})

    try {
      setLoading(true)
      await api.post('/api/auth/reset-password', { token, password: parsed.data.password })
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err: any) {
      setServerError(
        err.response?.status === 429
          ? 'Muitas tentativas. Tente novamente mais tarde.'
          : (err.response?.data?.message ?? 'Erro ao redefinir a senha')
      )
    } finally {
      setLoading(false)
    }
  }

  if (!token) {
    return (
      <AuthLayout
        title="Link inválido"
        description="O link de redefinição está incompleto, expirou ou já foi usado."
        footer={
          <Link to="/login" className={authLink}>
            Voltar para o login
          </Link>
        }
      >
        <Link to="/forgot-password" className={`${button.primary} w-full py-2.5`}>
          Solicitar nova recuperação
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Definir nova senha"
      description="Ao salvar, você será desconectado de todos os dispositivos."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthField
          id="password"
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="Mínimo de 8 caracteres."
        />

        <AuthField
          id="confirm"
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />

        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Salvando…' : 'Salvar nova senha'}
        </button>
      </form>
    </AuthLayout>
  )
}
