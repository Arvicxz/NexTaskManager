import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'

const ResetSchema = z
  .object({
    password: z.string().min(12, 'Senha deve ter no mínimo 12 caracteres').refine((v) => new TextEncoder().encode(v).length <= 72, 'Senha deve ter no máximo 72 bytes'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'As senhas não conferem',
    path: ['confirm'],
  })

type FormErrors = Partial<Record<'password' | 'confirm', string>>

const inputClass =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200'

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
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-md">
          <h1 className="mb-3 text-2xl font-bold text-gray-900">Link inválido</h1>
          <p className="mb-4 text-sm text-gray-600">
            O link de redefinição está incompleto, expirou ou já foi usado. Solicite um novo.
          </p>
          <Link to="/forgot-password" className="text-sm font-medium text-blue-600 hover:underline">
            Solicitar nova recuperação
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-md">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">Definir nova senha</h1>
        <p className="mb-6 text-sm text-gray-500">
          Ao salvar, você será desconectado de todos os dispositivos.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
              Nova senha
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              aria-describedby={errors.password ? 'password-error' : undefined}
              aria-invalid={!!errors.password}
            />
            {errors.password && (
              <p id="password-error" className="mt-1 text-xs text-red-600" role="alert">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="confirm" className="mb-1 block text-sm font-medium text-gray-700">
              Confirmar nova senha
            </label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={inputClass}
              aria-describedby={errors.confirm ? 'confirm-error' : undefined}
              aria-invalid={!!errors.confirm}
            />
            {errors.confirm && (
              <p id="confirm-error" className="mt-1 text-xs text-red-600" role="alert">
                {errors.confirm}
              </p>
            )}
          </div>

          {serverError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
              {serverError}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? 'Salvando...' : 'Salvar nova senha'}
          </button>
        </form>
      </div>
    </div>
  )
}
