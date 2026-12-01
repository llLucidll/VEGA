import { Crosshair, ScanLine } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { DashboardHeader } from './components/layout/DashboardHeader'
import { IncidentRail } from './components/layout/IncidentRail'
import { ChronosScrubber } from './components/overlays/ChronosScrubber'
import { ObserverDrawer } from './components/overlays/ObserverDrawer'
import { BlackoutOverlay } from './components/stages/BlackoutOverlay'
import { CouncilView } from './components/stages/CouncilView'
import { GhostProtocolPanel } from './components/stages/GhostProtocolPanel'
import { PanopticonCanvas, type PanopticonHandle } from './components/stages/PanopticonCanvas'
import { publicDemo } from './engine/publicDemo'
import { switchDataMode, vegaSource } from './engine/sourceManager'
import { useVegaStore } from './store/useVegaStore'
import './flight.css'

export function App() {
  const topology = useRef<PanopticonHandle>(null)
  const [headerHeight, setHeaderHeight] = useState(0)
  const threatMode = useVegaStore((s) => s.threatMode)
  const stage = useVegaStore((s) => s.stage)
  const selectedNode = useVegaStore((s) => s.selectedNodeId)
  const isWorkspace = stage === 'panopticon' || stage === 'ghost_protocol'
  const wardenDecisionId = useVegaStore((s) => s.wardenDecision?.decision_id)
  const setStage = useVegaStore((s) => s.setStage)

  useEffect(() => {
    // Open the Warden view once per decision; execution updates don't interrupt navigation.
    if (wardenDecisionId) setStage('blackout')
  }, [wardenDecisionId, setStage])

  useEffect(() => {
    // The public build never connects to a live backend; local builds still start live.
    if (publicDemo) vegaSource.start('benign-control')
    else switchDataMode('LIVE', true)
    return () => vegaSource.stop()
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const current = useVegaStore.getState().observerOpen
        useVegaStore.getState().setObserverOpen(!current)
      } else if (!publicDemo && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        const current = useVegaStore.getState().presenterOpen
        useVegaStore.getState().setPresenterOpen(!current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-threat-mode={threatMode}
        data-stage={stage}
        style={{ '--flight-top': `${headerHeight}px` } as CSSProperties}
        className="flight-shell relative h-dvh w-full overflow-hidden"
      >
        <DashboardHeader
          onHeightChange={setHeaderHeight}
          onRecenter={() => {
            topology.current?.recenter()
            setStage('panopticon')
          }}
        />

        <main className="relative h-full overflow-clip">
          {isWorkspace && <IncidentRail inspecting={stage === 'ghost_protocol'} />}
          <div className="flight-plot" data-workspace={isWorkspace}>
            <PanopticonCanvas ref={topology} />
            {isWorkspace && (
              <div className="flight-plot-header">
                <div className="flight-kicker">02 / Panopticon</div>
                <h1>Topology</h1>
                <div className="flight-plot-caption">
                  {stage === 'ghost_protocol' ? <ScanLine size={13} aria-hidden="true" /> : <Crosshair size={13} aria-hidden="true" />}
                  {stage === 'ghost_protocol' ? `Tracking ${selectedNode ?? 'endpoint'}` : 'Drag to rotate · Shift + drag to pan'}
                </div>
                {stage === 'panopticon' && (
                  <div className="globe-legend"><span>Projection mesh</span><span>Telemetry links</span></div>
                )}
              </div>
            )}
          </div>
          <GhostProtocolPanel />
          <CouncilView headerHeight={headerHeight} />
          <BlackoutOverlay />
        </main>

        <ChronosScrubber />
        <ObserverDrawer />
      </div>
    </MotionConfig>
  )
}

export default App
