// Iconos propios de la app. Reemplazan a los emojis, que se ven distinto en cada celular.
// Heredan el color del texto (currentColor) y el tamano se da con className (h-4 w-4).

type IconProps = { className?: string }

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

// Competencia
export function FlagIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M5 21V3" />
      <path d="M5 4h12l-2.5 4 2.5 4H5" />
    </svg>
  )
}

// Mejor marca
export function MedalIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="15" r="5" />
      <path d="M8 3l3 6.5M16 3l-3 6.5" />
    </svg>
  )
}
