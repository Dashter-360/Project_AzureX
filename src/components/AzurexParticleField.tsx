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

        return (
          <span
            className={index % 6 === 0 ? 'azurex-particle pixel' : 'azurex-particle'}
            key={index}
            style={{
              left: `${x}%`,
              top: `${y}%`,
              width: `${size}px`,
              height: `${size}px`,
              animationDelay: `${delay}s`,
              animationDuration: `${duration}s`,
            }}
          />
        )
      })}
    </div>
  )
}
