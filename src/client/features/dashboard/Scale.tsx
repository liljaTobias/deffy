type ScaleProps = { fraction: number }

export const Scale = ({ fraction }: ScaleProps) => {
  return (
    <svg viewBox="0 0 360 184" aria-hidden="true">
      {Array.from({ length: 61 }, (_, i) => (
        <line
          key={i}
          x1="180"
          x2="180"
          y1="5"
          y2={i % 5 ? 29 : 38}
          transform={`rotate(${i * 3 - 90} 180 180)`}
          stroke={i < Math.round(61 * fraction) ? 'var(--color-clay)' : 'var(--color-line)'}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
}
