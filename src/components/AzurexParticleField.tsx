import { useEffect, useRef } from 'react'

const PARTICLE_COUNT = 30

export default function AzurexParticleField() {
  const fieldRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>('.hero-section')
    if (!hero) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches) return

    let frame = 0
    let pointerX = 0
    let pointerY = 0
    let scrollY = 0

    const applyParallax = () => {
      const rect = hero.getBoundingClientRect()
      const progress = Math.max(-1, Math.min(1, -rect.top / Math.max(rect.height, 1)))
      hero.style.setProperty('--hero-scroll-y', `${progress * 22}px`)
      if (finePointer.matches) {
        hero.style.setProperty('--hero-pointer-x', `${pointerX * -10}px`)
        hero.style.setProperty('--hero-pointer-y', `${pointerY * -8}px`)
        hero.style.setProperty('--hero-content-x', `${pointerX * 4}px`)
        hero.style.setProperty('--hero-content-y', `${pointerY * 3}px`)
      }
      frame = 0
    }

    const scheduleParallax = () => {
      if (!frame) frame = window.requestAnimationFrame(applyParallax)
    }

    const handleHeroPointer = (event: PointerEvent) => {
      const rect = hero.getBoundingClientRect()
      pointerX = (event.clientX - rect.left) / rect.width - 0.5
      pointerY = (event.clientY - rect.top) / rect.height - 0.5
      scheduleParallax()
    }

    const resetPointer = () => {
      pointerX = 0
      pointerY = 0
      scheduleParallax()
    }

    window.addEventListener('scroll', scheduleParallax, { passive: true })
    window.addEventListener('resize', scheduleParallax, { passive: true })
    if (finePointer.matches) {
      hero.addEventListener('pointermove', handleHeroPointer, { passive: true })
      hero.addEventListener('pointerleave', resetPointer, { passive: true })
    }
    scheduleParallax()

    return () => {
      window.removeEventListener('scroll', scheduleParallax)
      window.removeEventListener('resize', scheduleParallax)
      hero.removeEventListener('pointermove', handleHeroPointer)
      hero.removeEventListener('pointerleave', resetPointer)
      if (frame) window.cancelAnimationFrame(frame)
      hero.style.removeProperty('--hero-scroll-y')
      hero.style.removeProperty('--hero-pointer-x')
      hero.style.removeProperty('--hero-pointer-y')
      hero.style.removeProperty('--hero-content-x')
      hero.style.removeProperty('--hero-content-y')
    }
  }, [])

  useEffect(() => {
    const field = fieldRef.current
    if (!field) return

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointerCapability = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (motionPreference.matches || !pointerCapability.matches) return

    let frame = 0
    let pointerX = 0
    let pointerY = 0

    const handlePointerMove = (event: PointerEvent) => {
      pointerX = event.clientX
      pointerY = event.clientY

      if (frame) return
      frame = window.requestAnimationFrame(() => {
        field.style.setProperty('--pointer-x', `${pointerX}px`)
        field.style.setProperty('--pointer-y', `${pointerY}px`)
        field.classList.add('is-pointer-active')
        frame = 0
      })
    }

    const handlePointerLeave = (event: PointerEvent) => {
      if (!event.relatedTarget) field.classList.remove('is-pointer-active')
    }

    const hero = document.querySelector('.hero-section')
    let observer: IntersectionObserver | undefined

    if (hero && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        ([entry]) => field.classList.toggle('is-hero-active', entry.isIntersecting),
        { threshold: 0.15 },
      )
      observer.observe(hero)
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerout', handlePointerLeave, { passive: true })

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerout', handlePointerLeave)
      if (frame) window.cancelAnimationFrame(frame)
      observer?.disconnect()
      field.classList.remove('is-pointer-active', 'is-hero-active')
    }
  }, [])

  return (
    <div ref={fieldRef} className="azurex-particle-field" aria-hidden="true">
      <span className="azurex-energy-trail" />
      <span className="azurex-energy-wave azurex-energy-wave-one" />
      <span className="azurex-energy-wave azurex-energy-wave-two" />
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
