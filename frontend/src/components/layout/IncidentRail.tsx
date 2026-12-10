import { ArrowUpRight, Crosshair, Play } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { publicDemo } from '../../engine/publicDemo'
import { startPublicIncident, vegaSource } from '../../engine/sourceManager'
import { useVegaStore } from '../../store/useVegaStore'

const signalTitles: Record<string, string> = {
  sensitive_staging_archive: 'Sensitive archive staged',
  anomalous_archive_command: 'Unusual archive command',
  unapproved_external_egress_and_probe: 'Unapproved outbound traffic',
}

export function IncidentRail({ inspecting }: { inspecting: boolean }) {
  const findings = useVegaStore((s) => s.findings)
  const events = useVegaStore((s) => s.events)
  const nodes = useVegaStore((s) => s.nodes)
  const selectedNodeId = useVegaStore((s) => s.selectedNodeId)
  const signal = useVegaStore((s) => s.councilSignal)
  const decision = useVegaStore((s) => s.wardenDecision)
  const simulated = useVegaStore((s) => s.dataMode === 'SIMULATED')
  const [picked, setPicked] = useState<string | null>(null)
  const items = useMemo(() => {
    const covered = new Set(findings.flatMap((finding) => finding.evidence_event_ids))
    return [
      ...findings.map((finding) => ({
        id: finding.finding_id,
        node: finding.source_id,
        eventIds: finding.evidence_event_ids,
        time: finding.created_at,
        title: signalTitles[finding.signal] ?? finding.signal.replace(/_/g, ' '),
      })),
      ...events.filter((event) => event.suspicious && !covered.has(event.event_id)).map((event) => ({
        id: event.event_id,
        node: event.source_id,
        eventIds: [event.event_id],
        time: event.event_time,
        title: event.summary ?? `Flagged ${event.channel} activity`,
      })),
    ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
  }, [findings, events])

  const status = decision?.execution_status
  const contained = status === 'contained' || status === 'contained_dry_run'
  const approvalNeeded = status === 'awaiting_authorization' && decision?.requires_human_approval && decision.approval_status === 'pending'
  const heading = contained ? 'Resolved' : approvalNeeded || status === 'denied' ? 'Needs attention' : 'In progress'
  const target = decision?.target_hosts?.[0] ?? signal?.source_ids[0] ?? items[0]?.node
  const targetLabel = decision?.target_hosts?.join(', ') || target
  const evidenceIds = signal?.evidence_event_ids ?? [...new Set(items.flatMap((item) => item.eventIds))]
  const summary = contained
    ? (status === 'contained_dry_run' && !publicDemo ? 'Dry run complete. No live containment was applied.' : `Containment complete${targetLabel ? ` · ${targetLabel}` : ''}. No action required.`)
    : approvalNeeded ? 'Review the proposed action to approve or deny containment.'
      : status === 'executing' ? 'Warden is applying the containment policy.'
        : status === 'denied' ? 'Containment was denied. Review the incident for next steps.'
          : 'VEGA is reviewing the flagged activity.'

  return (
    <aside className="flight-rail" aria-labelledby="incident-queue-title">
      <div className="flight-rail-head">
        <div className="flight-kicker"><span aria-hidden="true">01 / </span> Sentinel</div>
        <div className="flight-rail-heading">
          <h2 id="incident-queue-title">Incident queue</h2>
          <span className="flight-count">{signal || decision ? '01' : String(items.length).padStart(2, '0')}</span>
        </div>
      </div>
      {signal || decision ? (
        <section className="flight-incident-brief" aria-label="Incident brief">
          <div className="flight-kicker" data-resolved={contained}>{heading}</div>
          <h3>{signal?.severity ? `${signal.severity} · ` : ''}{targetLabel ?? 'Containment review'}</h3>
          {signal && <p>{signal.summary}</p>}
          <p role="status">{summary}</p>
          <div className="flex flex-wrap gap-2">
            {target && evidenceIds.length > 0 && (
              <button type="button" className="flight-button" onClick={() => {
                const state = useVegaStore.getState()
                state.selectNode(target)
                state.selectEvent(evidenceIds.find((id) => state.events.some((event) => event.event_id === id)) ?? null)
                state.setStage('ghost_protocol')
              }}>View evidence</button>
            )}
            {decision && (
              <button type="button" className="flight-button" onClick={() => useVegaStore.getState().setStage('blackout')}>
                {approvalNeeded ? 'Review approval' : 'Review containment'}
              </button>
            )}
          </div>
        </section>
      ) : items.length === 0 ? (
        <div className="flight-rail-empty">
          <Crosshair size={18} aria-hidden="true" />
          <div>
            <strong>No flagged activity</strong><p>Findings and flagged events appear here.</p>
            {simulated && <button type="button" className="flight-button mt-3" onClick={() => {
              if (publicDemo) startPublicIncident('vm-a')
              else if (vegaSource.mode === 'SIMULATED') vegaSource.injectAnomaly()
            }}><Play size={12} aria-hidden="true" /> Show sample incident</button>}
          </div>
        </div>
      ) : (
        <ul className="flight-queue">
          <AnimatePresence initial={false}>
            {items.map((item) => {
              const selected = inspecting && selectedNodeId === item.node && picked === item.id
              return (
                <motion.li key={item.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
                  <button type="button" aria-pressed={selected} onClick={() => {
                    setPicked(item.id)
                    const state = useVegaStore.getState()
                    state.selectNode(item.node)
                    state.selectEvent(item.eventIds.find((id) => state.events.some((ev) => ev.event_id === id)) ?? null)
                    state.setChronosExpanded(false)
                    state.setStage('ghost_protocol')
                  }}>
                    <span className="flight-queue-meta">{item.node}<time dateTime={item.time}>{item.time.includes('T') ? item.time.slice(11, 19) : item.time}</time></span>
                    <span className="flight-queue-title">{item.title}<ArrowUpRight size={14} aria-hidden="true" /></span>
                  </button>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
      <div className="flight-rail-foot"><span className="flight-kicker">Tracked endpoints</span><span>{String(nodes.filter((node) => node.source_id !== 'vega-core').length).padStart(2, '0')}</span></div>
    </aside>
  )
}
