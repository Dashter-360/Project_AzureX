import type { CSSProperties } from 'react'

const PARTICLE_COUNT = 30

export default function AzurexParticleField() {
  return (
    <div className="azurex-particle-field" aria-hidden="true">
      {Array.from({ length: PARTICLE_COUNT }, (_, index) => {
        const x = (index * 37 + 11) % 100
        const y = (index * 53 + 7) % 100
        const delay = -((index * 1.7) % 18)
        const duration = 13 + ((index * 7) % 12)
        const size = index % 6 === 0 ? 4 : index % 3 === 0 ? 3 : 2

        const style = {
          '--particle-x': `${x}%`,
          '--particle-y': `${y}%`,
          '--particle-delay': `${delay}s`,
          '--particle-duration': `${duration}s`,
          '--particle-size': `${size}px`,
        } as CSSProperties

        return (
          <span
            className={index % 6 === 0 ? 'azurex-particle pixel' : 'azurex-particle'}
            key={index}
            style={style}
          />
        )
      })}
    </div>
  )
}
