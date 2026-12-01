import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'
import { button } from '../../components/ui/styles'
import { AuthLayout, AuthAlert, authLink } from './AuthLayout'
import { AuthField } from './AuthField'

// Regras: senha de 8 caracteres a 72 bytes e confirmação igual à senha
const ResetSchema = z
  .object({
    password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres').refine((v) => new TextEncoder().encode(v).length <= 72, 'Senha deve ter no máximo 72 bytes'),
    confirm: z.string(),
  })
  // Erro de "não conferem" aparece no campo de confirmação
  .refine((v) => v.password === v.confirm, {
    message: 'As senhas não conferem',
    path: ['confirm'],
  })

// Erros por campo do formulário
type FormErrors = Partial<Record<'password' | 'confirm', string>>

/** Tela para definir uma nova senha a partir do link recebido. */
export default function ResetPasswordPage() {
  const navigate = useNavigate()
  // Parâmetros da URL (de onde vem o token)
  const [params] = useSearchParams()
  // Guarda o token em estado e o remove da URL (evita vazar em histórico/Referer)
  const [token] = useState(() => params.get('token') ?? '')

  // Valores dos campos
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  // Erros de validação por campo
  const [errors, setErrors] = useState<FormErrors>({})
  // Erro devolvido pela API
  const [serverError, setServerError] = useState('')
  // Indica envio em andamento
  const [loading, setLoading] = useState(false)

  // Tira o token da URL sem criar nova entrada no histórico
  useEffect(() => {
    if (params.has('token')) navigate('/reset-password', { replace: true })
  }, [params, navigate])

  // Valida e envia a nova senha
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Validação client-side
    const parsed = ResetSchema.safeParse({ password, confirm })
    if (!parsed.success) {
      // Junta a mensagem de cada campo inválido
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
      // Salva a senha e volta ao login com aviso de sucesso
      await api.post('/api/auth/reset-password', { token, password: parsed.data.password })
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err: any) {
      // 429 = limite de tentativas; senão usa a mensagem da API
      setServerError(
        err.response?.status === 429
          ? 'Muitas tentativas. Tente novamente mais tarde.'
          : (err.response?.data?.message ?? 'Erro ao redefinir a senha')
      )
    } finally {
      setLoading(false)
    }
  }

  // Sem token: link inválido, oferece pedir outro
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
      {/* Formulário de nova senha */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Campo da nova senha */}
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

        {/* Campo de confirmação */}
        <AuthField
          id="confirm"
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />

        {/* Erro do servidor */}
        {serverError && <AuthAlert tone="error">{serverError}</AuthAlert>}

        {/* Botão de envio (desativado enquanto carrega) */}
        <button type="submit" disabled={loading} className={`${button.primary} w-full py-2.5`}>
          {loading ? 'Salvando…' : 'Salvar nova senha'}
        </button>
      </form>
    </AuthLayout>
  )
}
