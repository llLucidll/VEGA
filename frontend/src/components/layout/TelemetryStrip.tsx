import { Lock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { formatTtl, measureTelemetry, sampleTelemetry } from '../../engine/telemetryMetrics'
import { publicDemo } from '../../engine/publicDemo'
import { useVegaStore } from '../../store/useVegaStore'

const count = new Intl.NumberFormat()

export function TelemetryStrip() {
  const dataMode = useVegaStore((s) => s.dataMode)
  const liveStatus = useVegaStore((s) => s.liveStatus)
  const hasWindowData = useVegaStore((s) => s.windows.length > 0)
  const windowId = useVegaStore((s) => s.activeWindowId)
  const ttl = useVegaStore((s) => s.ttlSecondsRemaining)
  const nodes = useVegaStore((s) => s.nodes)
  const events = useVegaStore((s) => s.events)
  const snapshotSaved = useVegaStore((s) => s.councilSignal?.snapshot_preserved)
  const [now, setNow] = useState(() => Date.now())
  const simulated = dataMode === 'SIMULATED'
  const liveReady = liveStatus === 'connected' && hasWindowData
  const available = simulated || liveReady

  useEffect(() => {
    if (!liveReady || simulated) return
    const tick = () => setNow(Date.now())
    const frame = window.requestAnimationFrame(tick)
    const timer = window.setInterval(tick, 1000)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [simulated, liveReady])

  const { samples, latestIngest, captured, flagged } = useMemo(() => sampleTelemetry(events), [events])
  const { eventsPerMinute, online, monitored } = measureTelemetry(
    samples,
    nodes,
    simulated ? latestIngest : now,
    dataMode,
  )
  const sourceLabel = publicDemo ? 'Streaming' : simulated ? 'Replay' : liveReady ? 'Live' : liveStatus === 'disconnected' ? 'Offline' : 'Connecting'
  const sourceTone = sourceLabel === 'Live' || sourceLabel === 'Streaming' ? 'bg-emerald-400' : sourceLabel === 'Offline' ? 'bg-rose-400' : 'bg-amber-300'

  const metrics = (
    <>
      <div className="flight-metric" title="Telemetry source status">
        <dt className="sr-only">Source</dt>
        <dd className="flex items-center gap-2 text-[10px] tracking-wider text-slate-200 uppercase">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${sourceTone}`} />
          {sourceLabel}
        </dd>
      </div>
      <Metric
        label="Ingest rate"
        value={available ? count.format(eventsPerMinute) : '—'}
        unit={available ? 'evt/min' : undefined}
        note={simulated && !publicDemo ? '60 seconds of recorded ingest time, ending at the latest replayed event.' : 'Events ingested in the last 60 seconds.'}
      />
      {!publicDemo && <Metric label="TTL" value={available ? formatTtl(ttl) : '—'} note="Telemetry retention countdown (minutes:seconds)." />}
      <Metric label="Active window" value={available ? windowId : '—'} />
      <Metric
        label="Nodes online"
        value={available ? `${online}/${monitored}` : '—'}
        note={simulated ? 'Simulated endpoints with a recent heartbeat, excluding isolated nodes and VEGA-CORE.' : 'Non-isolated endpoints with telemetry in the last 2 minutes. VEGA-CORE is not counted.'}
      />
      <Metric label="Captured" value={available ? count.format(captured) : '—'} note="Events currently loaded into the dashboard." />
      <Metric label="Flagged" value={available ? count.format(flagged) : '—'} note="Captured events marked suspicious." />
      {available && snapshotSaved && (
        <div className="flight-metric">
          <dt className="sr-only">Evidence</dt>
          <dd className="flex items-center gap-1.5 text-emerald-300">
            <Lock aria-hidden="true" className="size-3" />
            Snapshot preserved
          </dd>
        </div>
      )}
    </>
  )

  return (
    <aside className="flight-metrics pointer-events-auto" aria-label="Telemetry" tabIndex={0}>
      <dl>{metrics}</dl>
    </aside>
  )
}

function Metric({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="flight-metric" title={note}>
      <dt className="text-slate-400">
        {label}
        {note && <span className="sr-only"> ({note})</span>}
      </dt>
      <dd className="font-medium text-slate-100">
        {value}
        {unit && (
          <>
            <span aria-hidden="true" className="ml-1 text-[9px] font-normal text-slate-400">{unit}</span>
            <span className="sr-only"> events per minute</span>
          </>
        )}
      </dd>
    </div>
  )
}
