import { useState } from 'react'
import { resetPublicDemo, vegaSource } from '../../engine/sourceManager'
import { useVegaStore } from '../../store/useVegaStore'

export function PublicDemoControls() {
  const [started, setStarted] = useState(false)
  const scenario = useVegaStore((s) => s.scenarioId)
  const stage = useVegaStore((s) => s.stage)
  const hasDecision = useVegaStore((s) => s.wardenDecision !== null)

  const [label, advance] = !started && scenario === 'benign-control'
    ? ['Start demo', () => { resetPublicDemo(); setStarted(true) }] as const
    : scenario === 'benign-control'
      ? ['Show suspicious activity', () => vegaSource.injectAnomaly()] as const
      : hasDecision || stage === 'council'
        ? ['Review containment', () => vegaSource.jumpToStage('blackout')] as const
        : stage === 'ghost_protocol'
          ? ['See the verdict', () => vegaSource.jumpToStage('council')] as const
          : ['Inspect the alert', () => vegaSource.jumpToStage('ghost_protocol')] as const

  return (
    <div className="flight-header-actions flex-wrap">
      <span className="flight-kicker">Demo · Synthetic telemetry</span>
      <button type="button" className="flight-button" onClick={advance}>{label}</button>
      {(started || scenario !== 'benign-control') && <button type="button" className="flight-button" onClick={resetPublicDemo}>Reset demo</button>}
    </div>
  )
}
