import { useVegaEyeState } from '../../store/useVegaEyeState'

const STATUS_LABEL = {
  idle: 'Monitoring. No anomalies detected.',
  alert: 'Anomaly detected.',
  investigating: 'Council investigation in progress.',
} as const

export function VegaBrand({ onRecenter }: { onRecenter: () => void }) {
  const state = useVegaEyeState()
  if (state === 'warden') return null

  return (
    <>
      <span id="vega-eye-status" role="status" className="sr-only">{STATUS_LABEL[state]}</span>
      <button type="button" className="flight-brand" onClick={onRecenter} aria-label="VEGA — recenter topology" title="Recenter topology">
        <svg aria-hidden="true" viewBox="0 0 208 67" width="71" height="24" fill="currentColor">
          <path d="M1 0H15V44L26 37V0H39V45L2 66V2Z" />
          <path transform="translate(10)" d="M47 0H78L85 4V11H71V9H60V20H76V29H60V44L71 37V35H85V45L48 66V2Z" />
          <path transform="translate(20)" d="M93 0H124L131 4V11H117V9H107V37L117 43V33H112V24H131V66L94 45V2Z" />
          <path transform="translate(30)" fillRule="evenodd" d="M151 0H177V67L163 59V33H151V54L139 47V3ZM151 9V24H163V9Z" />
        </svg>
      </button>
    </>
  )
}
