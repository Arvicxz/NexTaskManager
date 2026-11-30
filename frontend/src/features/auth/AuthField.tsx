import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon } from '../../components/ui/Icon'
import { field } from '../../components/ui/styles'

interface AuthFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> {
  id: string
  label: string
  error?: string
  /** Texto de apoio abaixo do campo (oculto quando há erro). */
  hint?: ReactNode
  /** Ação à direita do rótulo (ex.: "Esqueci minha senha"). */
  labelAction?: ReactNode
}

/** Campo de formulário com rótulo, dica e erro acessíveis. Senhas ganham botão de mostrar/ocultar. */
export function AuthField({ id, label, error, hint, labelAction, type = 'text', ...inputProps }: AuthFieldProps) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className={`${field.label} mb-0`}>
          {label}
        </label>
        {labelAction}
      </div>

      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          className={`${field.input} py-2.5 ${isPassword ? 'pr-10' : ''} ${
            error ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20' : ''
          }`}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={visible}
            aria-controls={id}
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} className="h-4 w-4" />
          </button>
        )}
      </div>

      {error ? (
        <p id={`${id}-error`} className={field.error} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
