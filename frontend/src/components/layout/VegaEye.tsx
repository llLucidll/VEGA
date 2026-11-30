import { motion, useReducedMotion } from 'motion/react'
import { useId } from 'react'
import type { VegaEyeState } from '../../store/useVegaEyeState'

const WARDEN_APERTURE = 'M1.3 11.4C7 10.2 11 3.8 18 3.8S29 10.2 34.7 11.4C30 15.8 25.3 20.4 18 20.4S6 15.8 1.3 11.4Z'
const WARDEN_PUPIL = 'M18 1.5C21.1 7.4 21.4 15.9 18 22.5 14.6 15.9 14.9 7.4 18 1.5Z'
const IRIS_FIBERS = Array.from({ length: 40 }, (_, i) => {
  const angle = i * Math.PI / 20
  const inner = 3.1 + (i % 3) * .4
  const outer = 6.2 + (i % 4) * .45
  return `M${18 + Math.cos(angle) * inner} ${12 + Math.sin(angle) * inner}L${18 + Math.cos(angle + .08) * outer} ${12 + Math.sin(angle + .08) * outer}`
}).join(' ')
// Matching Bézier commands let the lens open from a short, readable idle seam.
const CORE_CLOSED = 'M2 12C8 12 12 14 18 14C24 14 28 12 34 12C28 12 24 14 18 14C12 14 8 12 2 12Z'
const CORE_OPEN = 'M2 12C8 6 12 4 18 4C24 4 28 6 34 12C28 18 24 20 18 20C12 20 8 18 2 12Z'
const CORE_EASING = [.22, 1, .36, 1] as const

export function VegaEye({
  state,
  className,
  wardenScan = false,
}: {
  state: VegaEyeState
  className?: string
  wardenScan?: boolean
}) {
  const apertureId = useId()
  const reduceMotion = useReducedMotion()
  const closed = state === 'idle'

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-eye-state={state}
      viewBox="0 0 36 24"
      fill="currentColor"
      className={className}
    >
      {state === 'warden' ? (
        <>
          <defs>
            <clipPath id={apertureId}><path d={WARDEN_APERTURE} /></clipPath>
            <linearGradient id={`${apertureId}-lid`} x2="0" y2="1">
              <stop stopColor="#ffb28c" />
              <stop offset=".48" stopColor="#e15847" />
              <stop offset="1" stopColor="#6b231f" />
            </linearGradient>
            <radialGradient id={`${apertureId}-iris`}>
              <stop stopColor="#fff0c8" />
              <stop offset=".32" stopColor="#ffb16c" />
              <stop offset=".68" stopColor="#db4936" />
              <stop offset="1" stopColor="#3a0d0e" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d={WARDEN_APERTURE} fill="#261111" />
          <g clipPath={`url(#${apertureId})`}>
            <g className={wardenScan ? 'warden-gaze' : undefined}>
              <ellipse cx="18" cy="12" rx="10.5" ry="12" fill={`url(#${apertureId}-iris)`} />
              <path d={IRIS_FIBERS} fill="none" stroke="#ffd2a2" strokeOpacity=".34" strokeWidth=".095" />
              <path d={WARDEN_PUPIL} className={wardenScan ? 'warden-slit' : undefined} fill="#12090a" />
            </g>
          </g>
          <path d={WARDEN_APERTURE} fill="none" stroke={`url(#${apertureId}-lid)`} strokeWidth=".36" strokeLinejoin="round" />
          <path d="M8.2 8.1Q18 -.7 27.8 8.1M9.5 18.4Q18 23.7 26.5 18.4" fill="none" stroke="#dc6b5b" strokeOpacity=".28" strokeWidth=".16" />
        </>
      ) : (
        <>
          <defs>
            <linearGradient id={`${apertureId}-rim`} x2="0" y2="1">
              <stop stopColor="#f4fffc" />
              <stop offset=".45" stopColor="currentColor" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".5" />
            </linearGradient>
            <radialGradient id={`${apertureId}-lens`}>
              <stop stopColor="#09151c" />
              <stop offset=".53" stopColor="#09151c" />
              <stop offset=".76" stopColor="currentColor" stopOpacity=".72" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".18" />
            </radialGradient>
            <clipPath id={apertureId}>
              <motion.path
                initial={false}
                animate={{ d: closed ? CORE_CLOSED : CORE_OPEN }}
                transition={{ duration: reduceMotion ? 0 : closed ? .24 : .48, ease: CORE_EASING }}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${apertureId})`}>
            <rect x="1" y="3" width="34" height="18" fill="#07171f" />
            <path d="M2 12H10m16 0h8" stroke="currentColor" strokeOpacity=".46" strokeWidth=".7" />
            <g className={closed ? undefined : 'vega-eye-scan'}>
              <circle cx="18" cy="12" r="6.7" fill={`url(#${apertureId}-lens)`} stroke="currentColor" strokeWidth=".5" />
              <circle cx="18" cy="12" r="5.35" fill="none" stroke="#efffff" strokeWidth=".65" strokeOpacity=".73" strokeDasharray="4.8 3.6" transform="rotate(-16 18 12)" />
              <circle cx="18" cy="12" r="2.35" fill="#061117" stroke="currentColor" strokeWidth=".62" />
              <circle cx="17.25" cy="11.2" r=".65" fill="#efffff" />
            </g>
          </g>
          <motion.path
            d={CORE_OPEN}
            initial={false}
            animate={{ d: closed ? CORE_CLOSED : CORE_OPEN }}
            transition={{ duration: reduceMotion ? 0 : closed ? .24 : .48, ease: CORE_EASING }}
            fill="none"
            stroke={`url(#${apertureId}-rim)`}
            strokeWidth="1.22"
            strokeLinejoin="round"
          />
          <motion.path
            d="M15.7 16.8h4.6"
            initial={false}
            animate={{ opacity: closed ? .7 : 0 }}
            transition={{ duration: reduceMotion ? 0 : .18 }}
            fill="none"
            stroke="currentColor"
            strokeWidth=".75"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}
