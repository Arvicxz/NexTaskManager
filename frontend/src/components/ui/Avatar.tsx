/** Pega as iniciais dos dois primeiros nomes, em maiúsculas. */
export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

// Tamanhos disponíveis do avatar
const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
} as const

// Props: nome da pessoa, tamanho e classes extras
interface AvatarProps {
  name: string
  size?: keyof typeof SIZES
  className?: string
}

/** Avatar com iniciais. O nome completo fica no title e no texto acessível. */
export function Avatar({ name, size = 'sm', className = '' }: AvatarProps) {
  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-brand-100 bg-brand-50 font-semibold text-brand-700 ${SIZES[size]} ${className}`}
    >
      {/* Iniciais visíveis; nome completo só para leitor de tela */}
      <span aria-hidden="true">{getInitials(name)}</span>
      <span className="sr-only">{name}</span>
    </span>
  )
}
