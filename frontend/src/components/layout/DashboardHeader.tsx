import { AudioLines, Clapperboard, Radio } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { switchDataMode } from '../../engine/sourceManager'
import { useVegaStore } from '../../store/useVegaStore'
import { publicDemo } from '../../engine/publicDemo'
import { PresenterBar } from './PresenterBar'
import { PublicDemoControls } from './PublicDemoControls'
import { TelemetryStrip } from './TelemetryStrip'
import { VegaBrand } from './VegaBrand'

interface DashboardHeaderProps {
  onRecenter: () => void
  onHeightChange: (height: number) => void
}

export function DashboardHeader({ onRecenter, onHeightChange }: DashboardHeaderProps) {
  const headerStack = useRef<HTMLDivElement>(null)
  const stage = useVegaStore((s) => s.stage)
  const simulated = useVegaStore((s) => s.dataMode === 'SIMULATED')
  const openObserver = useVegaStore((s) => s.setObserverOpen)
  const wardenActive = stage === 'blackout'
  const showTelemetry = stage === 'panopticon' || stage === 'ghost_protocol' || stage === 'council'

  useEffect(() => {
    const stack = headerStack.current
    if (!stack) return
    const observer = new ResizeObserver(() => onHeightChange(stack.offsetHeight))
    observer.observe(stack)
    return () => observer.disconnect()
  }, [onHeightChange])

  return (
    <div ref={headerStack} className={`pointer-events-none absolute inset-x-0 z-30 ${wardenActive ? 'top-16' : 'top-0'}`}>
      {!wardenActive && (
        <header className="flight-header pointer-events-auto">
          <div className="flight-identity">
            <VegaBrand onRecenter={onRecenter} />
            <span className="flight-kicker">Operations<br />workspace</span>
          </div>
          <div className="flight-header-actions flex-wrap">
            {publicDemo ? <PublicDemoControls /> : (
              <button type="button" className="flight-button" onClick={() => switchDataMode(simulated ? 'LIVE' : 'SIMULATED')}>
                {simulated ? <Radio size={14} aria-hidden="true" /> : <Clapperboard size={14} aria-hidden="true" />}
                {simulated ? 'Switch to live' : 'Load demo'}
              </button>
            )}
            <button type="button" className="flight-button" onClick={() => openObserver(true)}>
              <AudioLines size={14} aria-hidden="true" /> Observer <kbd>⌘/Ctrl K</kbd>
            </button>
          </div>
        </header>
      )}
      {!wardenActive && showTelemetry && <TelemetryStrip />}
      {!publicDemo && <PresenterBar />}
    </div>
  )
}
