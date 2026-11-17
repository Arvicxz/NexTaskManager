import { useState } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import api from '../../lib/api'

const EmailSchema = z.string().email('Email inválido')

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

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-md">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">Recuperar senha</h1>

        {sent ? (
          <div className="space-y-4">
            <p className="rounded-lg bg-green-50 px-3 py-3 text-sm text-green-700" role="status">
              Pedido registrado. Se o email estiver cadastrado, um administrador vai gerar um link
              de redefinição e entregar a você. Fale com ele para receber o link.
            </p>
            <Link
              to="/login"
              className="block text-center text-sm font-medium text-blue-600 hover:underline"
            >
              Voltar para o login
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm text-gray-500">
              Informe seu email. Um administrador receberá o pedido e vai te entregar um link para
              definir uma nova senha.
            </p>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  aria-describedby={error ? 'email-error' : undefined}
                  aria-invalid={!!error}
                />
                {error && (
                  <p id="email-error" className="mt-1 text-xs text-red-600" role="alert">
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {loading ? 'Enviando...' : 'Solicitar recuperação'}
              </button>
            </form>

            <p className="mt-4 text-center text-sm text-gray-600">
              <Link to="/login" className="font-medium text-blue-600 hover:underline">
                Voltar para o login
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
