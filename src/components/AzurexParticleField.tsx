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
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const targets = document.querySelectorAll<HTMLElement>([
      '.server-strip > *',
      'main > section:not(.hero-section) .section-heading',
      '.public-announcement-card',
      '.live-status-card',
      '.connection-card',
      '.guide-item',
      '.smp-feature-card',
      '.about-copy',
      '.about-section > .text-link',
      '.community-section > :not(.home-bg-slideshow)',
    ].join(','))

    if (!targets.length) return
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return

    const sectionIndexes = new Map<Element, number>()
    targets.forEach((element) => {
      const group = element.closest('section') ?? element.parentElement ?? document.body
      const index = sectionIndexes.get(group) ?? 0
      sectionIndexes.set(group, index + 1)
      element.style.setProperty('--azurex-reveal-index', String(index))
      element.classList.add('azurex-scroll-reveal')
    })

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const element = entry.target as HTMLElement
          element.classList.add('is-visible')
          observer.unobserve(element)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -45px 0px' },
    )

    targets.forEach((element) => observer.observe(element))

    return () => {
      observer.disconnect()
      targets.forEach((element) => {
        element.classList.remove('azurex-scroll-reveal', 'is-visible')
        element.style.removeProperty('--azurex-reveal-index')
      })
    }
  }, [])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return

    const sections = document.querySelectorAll<HTMLElement>(
      'main > section:not(.hero-section), main > .server-strip',
    )
    if (!sections.length) return

    const flowElements: HTMLElement[] = []

    sections.forEach((section) => {
      const flow = document.createElement('span')
      flow.className = 'azurex-section-flow'
      flow.setAttribute('aria-hidden', 'true')
      section.appendChild(flow)
      section.classList.add('azurex-flow-host')
      flowElements.push(flow)
    })

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const section = entry.target as HTMLElement
          section.classList.toggle('azurex-flow-active', entry.isIntersecting)
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -8% 0px' },
    )

    sections.forEach((section) => observer.observe(section))

    return () => {
      observer.disconnect()
      sections.forEach((section) => {
        section.classList.remove('azurex-flow-host', 'azurex-flow-active')
      })
      flowElements.forEach((flow) => flow.remove())
    }
  }, [])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    const cards = document.querySelectorAll<HTMLElement>([
      '.public-announcement-card',
      '.live-status-card',
      '.connection-card',
      '.guide-item',
      '.smp-feature-card',
    ].join(','))

    const cleanups: Array<() => void> = []

    cards.forEach((card) => {
      const handleMove = (event: PointerEvent) => {
        const rect = card.getBoundingClientRect()
        card.style.setProperty('--azurex-spotlight-x', `${event.clientX - rect.left}px`)
        card.style.setProperty('--azurex-spotlight-y', `${event.clientY - rect.top}px`)
        card.classList.add('azurex-spotlight-active')
      }

      const handleLeave = () => card.classList.remove('azurex-spotlight-active')

      card.addEventListener('pointermove', handleMove, { passive: true })
      card.addEventListener('pointerleave', handleLeave, { passive: true })
      cleanups.push(() => {
        card.removeEventListener('pointermove', handleMove)
        card.removeEventListener('pointerleave', handleLeave)
        card.classList.remove('azurex-spotlight-active')
        card.style.removeProperty('--azurex-spotlight-x')
        card.style.removeProperty('--azurex-spotlight-y')
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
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


  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    const targets = document.querySelectorAll<HTMLElement>([
      '.primary-button',
      '.secondary-button',
      '.nav-button',
      '.hero-ip-button',
      '.connection-main-button',
      '.smp-feature-link',
    ].join(','))

    const cleanups: Array<() => void> = []

    targets.forEach((target) => {
      let stableRect: DOMRect | null = null

      const handleEnter = () => {
        // Keep the original hit area while the magnetic offset is moving.
        stableRect = target.getBoundingClientRect()
      }

      const handleMove = (event: PointerEvent) => {
        if (!stableRect) stableRect = target.getBoundingClientRect()
        const offsetX = (event.clientX - (stableRect.left + stableRect.width / 2)) / Math.max(stableRect.width / 2, 1)
        const offsetY = (event.clientY - (stableRect.top + stableRect.height / 2)) / Math.max(stableRect.height / 2, 1)
        target.style.setProperty('--azurex-magnetic-x', `${Math.max(-1, Math.min(1, offsetX)) * 3}px`)
        target.style.setProperty('--azurex-magnetic-y', `${Math.max(-1, Math.min(1, offsetY)) * 2}px`)
        target.classList.add('azurex-magnetic-active')
      }

      const handleLeave = () => {
        stableRect = null
        target.classList.remove('azurex-magnetic-active')
        target.style.setProperty('--azurex-magnetic-x', '0px')
        target.style.setProperty('--azurex-magnetic-y', '0px')
      }

      target.addEventListener('pointerenter', handleEnter, { passive: true })
      target.addEventListener('pointermove', handleMove, { passive: true })
      target.addEventListener('pointerleave', handleLeave, { passive: true })
      cleanups.push(() => {
        target.removeEventListener('pointerenter', handleEnter)
        target.removeEventListener('pointermove', handleMove)
        target.removeEventListener('pointerleave', handleLeave)
        target.classList.remove('azurex-magnetic-active')
        target.style.removeProperty('--azurex-magnetic-x')
        target.style.removeProperty('--azurex-magnetic-y')
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

  // Minecraft-inspired voxel bursts on interactive actions.
  useEffect(() => {
    const field = fieldRef.current
    if (!field) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    const handleAction = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return

      const control = target.closest<HTMLElement>('a, button, [role="button"]')
      if (!control || control.matches(':disabled, [aria-disabled="true"]')) return
      if (control.closest('[data-no-voxel]')) return

      const burst = document.createElement('span')
      burst.className = 'azurex-voxel-burst'
      burst.setAttribute('aria-hidden', 'true')
      burst.style.left = `${event.clientX}px`
      burst.style.top = `${event.clientY}px`

      const shades = ['blue', 'ice', 'deep']
      for (let index = 0; index < 8; index += 1) {
        const voxel = document.createElement('span')
        const angle = (Math.PI * 2 * index) / 8 + (index % 2 ? 0.18 : 0)
        const distance = 22 + ((index * 13) % 19)
        voxel.className = `azurex-voxel azurex-voxel-${shades[index % shades.length]}`
        voxel.style.setProperty('--voxel-x', `${Math.cos(angle) * distance}px`)
        voxel.style.setProperty('--voxel-y', `${Math.sin(angle) * distance - 8}px`)
        voxel.style.setProperty('--voxel-spin', `${index % 2 ? 135 : -135}deg`)
        voxel.addEventListener('animationend', () => {
          voxel.remove()
          if (!burst.childElementCount) burst.remove()
        }, { once: true })
        burst.appendChild(voxel)
      }

      field.appendChild(burst)
    }

    document.addEventListener('click', handleAction, true)
    return () => document.removeEventListener('click', handleAction, true)
  }, [])

  // Brief End-style portal pulse for navigation links.
  useEffect(() => {
    const field = fieldRef.current
    if (!field) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    const handleNavigation = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return

      const link = target.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.target === '_blank' || event.defaultPrevented) return
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (link.hasAttribute('download') || link.getAttribute('aria-disabled') === 'true') return

      const portal = document.createElement('span')
      portal.className = 'azurex-portal-flash'
      portal.setAttribute('aria-hidden', 'true')
      portal.style.left = `${event.clientX}px`
      portal.style.top = `${event.clientY}px`

      const core = document.createElement('span')
      core.className = 'azurex-portal-core'
      portal.appendChild(core)
      field.appendChild(portal)

      portal.addEventListener('animationend', () => portal.remove(), { once: true })
    }

    document.addEventListener('click', handleNavigation, true)
    return () => document.removeEventListener('click', handleNavigation, true)
  }, [])

  // Small XP-orb trail that briefly follows deliberate pointer movement.
  useEffect(() => {
    const field = fieldRef.current
    if (!field) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    let lastX = 0
    let lastY = 0
    let hasPosition = false
    let lastSpawn = 0

    const handlePointerMove = (event: PointerEvent) => {
      const dx = event.clientX - lastX
      const dy = event.clientY - lastY
      if (hasPosition && dx * dx + dy * dy < 16 * 16) return

      const now = performance.now()
      if (now - lastSpawn < 32) return

      lastX = event.clientX
      lastY = event.clientY
      hasPosition = true
      lastSpawn = now

      const orb = document.createElement('span')
      orb.className = 'azurex-xp-orb'
      orb.setAttribute('aria-hidden', 'true')
      orb.style.left = `${event.clientX}px`
      orb.style.top = `${event.clientY}px`
      field.appendChild(orb)
      orb.addEventListener('animationend', () => orb.remove(), { once: true })
    }

    const resetTrail = () => {
      hasPosition = false
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('blur', resetTrail)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('blur', resetTrail)
      field.querySelectorAll('.azurex-xp-orb').forEach((orb) => orb.remove())
    }
  }, [])

  // One-pass enchantment glint that sweeps across cards when they are entered.
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    const cards = document.querySelectorAll<HTMLElement>([
      '.public-announcement-card',
      '.live-status-card',
      '.connection-card',
      '.guide-item',
      '.smp-feature-card',
    ].join(','))

    const cleanups: Array<() => void> = []

    cards.forEach((card) => {
      const originalPosition = card.style.position
      if (window.getComputedStyle(card).position === 'static') {
        card.style.position = 'relative'
      }

      const handleEnter = () => {
        card.querySelector('.azurex-card-glint')?.remove()
        const glint = document.createElement('span')
        glint.className = 'azurex-card-glint'
        glint.setAttribute('aria-hidden', 'true')
        glint.addEventListener('animationend', () => glint.remove(), { once: true })
        card.appendChild(glint)
      }

      const handleLeave = () => {
        card.querySelector('.azurex-card-glint')?.remove()
      }

      card.addEventListener('pointerenter', handleEnter, { passive: true })
      card.addEventListener('pointerleave', handleLeave, { passive: true })
      cleanups.push(() => {
        card.removeEventListener('pointerenter', handleEnter)
        card.removeEventListener('pointerleave', handleLeave)
        card.querySelector('.azurex-card-glint')?.remove()
        card.style.position = originalPosition
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

  // Brief rune sparks around cards when the pointer enters them.
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    const cards = document.querySelectorAll<HTMLElement>([
      '.public-announcement-card',
      '.live-status-card',
      '.connection-card',
      '.guide-item',
      '.smp-feature-card',
    ].join(','))

    const cleanups: Array<() => void> = []

    cards.forEach((card) => {
      const positions = [
        { left: '14%', top: '24%', delay: '0ms' },
        { left: '84%', top: '30%', delay: '90ms' },
        { left: '24%', top: '78%', delay: '160ms' },
        { left: '76%', top: '74%', delay: '50ms' },
      ]

      const handleEnter = () => {
        card.querySelectorAll('.azurex-rune-spark').forEach((spark) => spark.remove())
        positions.forEach((position) => {
          const spark = document.createElement('span')
          spark.className = 'azurex-rune-spark'
          spark.setAttribute('aria-hidden', 'true')
          spark.style.left = position.left
          spark.style.top = position.top
          spark.style.animationDelay = position.delay
          spark.addEventListener('animationend', () => spark.remove(), { once: true })
          card.appendChild(spark)
        })
      }

      const handleLeave = () => {
        card.querySelectorAll('.azurex-rune-spark').forEach((spark) => spark.remove())
      }

      card.addEventListener('pointerenter', handleEnter, { passive: true })
      card.addEventListener('pointerleave', handleLeave, { passive: true })
      cleanups.push(() => {
        card.removeEventListener('pointerenter', handleEnter)
        card.removeEventListener('pointerleave', handleLeave)
        handleLeave()
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

  // Tiny pixel sparks give buttons a restrained Minecraft-style hover response.
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (reducedMotion.matches || !finePointer.matches) return

    const controls = document.querySelectorAll<HTMLElement>([
      'button:not(:disabled)',
      '.primary-button',
      '.secondary-button',
      '.nav-button',
      '.hero-ip-button',
      '.connection-main-button',
      '.smp-feature-link',
    ].join(','))

    const cleanups: Array<() => void> = []

    controls.forEach((control) => {
      const handleEnter = () => {
        control.querySelectorAll('.azurex-button-spark').forEach((spark) => spark.remove())
        const points = [
          { left: '12%', top: '22%', delay: '0ms' },
          { left: '88%', top: '28%', delay: '75ms' },
          { left: '72%', top: '78%', delay: '135ms' },
        ]

        points.forEach((point) => {
          const spark = document.createElement('span')
          spark.className = 'azurex-button-spark'
          spark.setAttribute('aria-hidden', 'true')
          spark.style.left = point.left
          spark.style.top = point.top
          spark.style.animationDelay = point.delay
          spark.addEventListener('animationend', () => spark.remove(), { once: true })
          control.appendChild(spark)
        })
      }

      const handleLeave = () => {
        control.querySelectorAll('.azurex-button-spark').forEach((spark) => spark.remove())
      }

      control.addEventListener('pointerenter', handleEnter, { passive: true })
      control.addEventListener('pointerleave', handleLeave, { passive: true })
      cleanups.push(() => {
        control.removeEventListener('pointerenter', handleEnter)
        control.removeEventListener('pointerleave', handleLeave)
        handleLeave()
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

  // Global reading progress line tracks how far the visitor has scrolled.
  useEffect(() => {
    const field = fieldRef.current
    if (!field) return

    let frame = 0
    const updateProgress = () => {
      const root = document.documentElement
      const scrollableHeight = Math.max(root.scrollHeight - window.innerHeight, 0)
      const progress = scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0
      field.style.setProperty('--azurex-scroll-progress', String(Math.max(0, Math.min(1, progress))))
      frame = 0
    }

    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateProgress)
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate, { passive: true })
    updateProgress()

    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      if (frame) window.cancelAnimationFrame(frame)
      field.style.removeProperty('--azurex-scroll-progress')
    }
  }, [])

  // Pause decorative CSS motion while this tab is in the background.
  useEffect(() => {
    const root = document.documentElement
    const updateVisibility = () => {
      root.classList.toggle(
        'azurex-page-hidden',
        document.visibilityState !== 'visible',
      )
    }

    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)

    return () => {
      document.removeEventListener('visibilitychange', updateVisibility)
      root.classList.remove('azurex-page-hidden')
    }
  }, [])


  // Keep the homepage section link in sync with the section currently being read.
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.nav-links')
    if (!nav || !('IntersectionObserver' in window)) return

    const sectionIds = ['home', 'smp', 'announcements', 'connect', 'status', 'about', 'community']
    const links = new Map<string, HTMLAnchorElement>()

    sectionIds.forEach((id) => {
      const link = nav.querySelector<HTMLAnchorElement>(`a[href="#${id}"]`)
      const section = document.getElementById(id)
      if (link && section) links.set(id, link)
    })

    if (!links.size) return

    const clearActiveLink = () => {
      links.forEach((link) => {
        link.classList.remove('azurex-section-current')
        link.removeAttribute('aria-current')
      })
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)

        if (!visibleSections.length) return

        clearActiveLink()
        const activeId = (visibleSections[0].target as HTMLElement).id
        const activeLink = links.get(activeId)
        activeLink?.classList.add('azurex-section-current')
        activeLink?.setAttribute('aria-current', 'location')
      },
      { threshold: [0.1, 0.25, 0.5], rootMargin: '-28% 0px -58% 0px' },
    )

    links.forEach((_, id) => {
      const section = document.getElementById(id)
      if (section) observer.observe(section)
    })

    return () => {
      observer.disconnect()
      clearActiveLink()
    }
  }, [])

  return (
    <div ref={fieldRef} className="azurex-particle-field" aria-hidden="true">
      <span className="azurex-scroll-progress" />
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
