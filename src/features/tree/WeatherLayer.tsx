import { useMemo } from 'react'
import { hemisphereFor, seasonOf, weatherParticles, type Season, type WeatherPref } from '../../domain/weather'

const LOOK: Record<Season, { className: string; color: string; radius: string; label: string }> = {
  winter: { className: 'weather-fall', color: '#f5f5f4', radius: '9999px', label: 'snow' },
  spring: { className: 'weather-drift', color: '#f9a8d4', radius: '70% 0 70% 0', label: 'blossom petals' },
  summer: { className: 'weather-glow', color: '#fde047', radius: '9999px', label: 'fireflies' },
  autumn: { className: 'weather-drift', color: '#ea8a3c', radius: '0 70% 0 70%', label: 'falling leaves' },
}

/**
 * Seasonal weather over the tree stage (review I-G9), cosmetic only.
 * Still (no animation) under reduced motion; see index.css.
 */
export function WeatherLayer({ pref, seed, now = Date.now(), bright = false }: { pref: WeatherPref; seed: number; now?: number; bright?: boolean }) {
  const month = new Date(now).getMonth()
  const season = pref === 'off' ? null : seasonOf(month, hemisphereFor(pref, new Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''))
  const particles = useMemo(() => (season ? weatherParticles(season, seed) : []), [season, seed])
  // Fireflies only show against a dark sky.
  if (!season || (bright && season === 'summer')) return null
  const look = LOOK[season]
  return (
    <div aria-hidden="true" data-weather={season} className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      {particles.map((p, i) => (
        <span
          key={i}
          className={`absolute ${look.className}`}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.size,
            background: look.color,
            borderRadius: look.radius,
            opacity: season === 'summer' ? 0.9 : 0.75,
            boxShadow:
              season === 'summer'
                ? `0 0 ${p.size * 3}px ${look.color}`
                : bright && season === 'winter'
                  ? '0 0 1px 1px rgba(51, 65, 85, 0.55)'
                  : undefined,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  )
}
