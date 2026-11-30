import { AlertOctagon, ArrowLeft, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { publicDemo } from '../../engine/publicDemo'
import { resetPublicDemo, vegaSource } from '../../engine/sourceManager'
import { isWardenApprovalExpired, isWardenApprovalPending } from '../../engine/wardenApproval'
import { useVegaStore } from '../../store/useVegaStore'
import { VegaCoreMark } from '../layout/VegaCoreMark'
import { VegaEye } from '../layout/VegaEye'
import './warden.css'

export function BlackoutOverlay() {
  const stage = useVegaStore((s) => s.stage)
  const dataMode = useVegaStore((s) => s.dataMode)
  const liveStatus = useVegaStore((s) => s.liveStatus)
  const wardenDecision = useVegaStore((s) => s.wardenDecision)
  const wardenRequest = useVegaStore((s) => s.wardenRequest)
  const setStage = useVegaStore((s) => s.setStage)
  const [now, setNow] = useState(() => Date.now())

  const isLive = dataMode === 'LIVE'
  const awaitingApproval = isWardenApprovalPending(wardenDecision)
  const trackApprovalExpiry = isLive && stage === 'blackout' && awaitingApproval
  useEffect(() => {
    if (!trackApprovalExpiry) return
    const tick = () => setNow(Date.now())
    const frame = window.requestAnimationFrame(tick)
    const timer = window.setInterval(tick, 1000)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [trackApprovalExpiry])

  const approvalExpired = isLive && awaitingApproval && isWardenApprovalExpired(wardenDecision, now)
  const requestPending = isLive && wardenRequest?.status === 'pending'
  const requestError = isLive && wardenRequest?.status === 'error' &&
    wardenRequest.decisionId === wardenDecision?.decision_id ? wardenRequest.message : null
  const offline = isLive && liveStatus !== 'connected'
  const approvalDisabled = requestPending || offline || approvalExpired
  const isDryRun = wardenDecision?.dry_run ?? !isLive
  const isAutoJev = Boolean(wardenDecision && !wardenDecision.requires_human_approval)
  const isContained =
    wardenDecision?.execution_status === 'contained' ||
    wardenDecision?.execution_status === 'contained_dry_run'
  const isExecuting = wardenDecision?.execution_status === 'executing'
  const isDenied = wardenDecision?.execution_status === 'denied'
  const containmentStatus = isContained
    ? isAutoJev
      ? isDryRun
        ? 'Auto-contained by Jev (dry run)'
        : 'Auto-contained by Jev — live enforcement active'
      : isDryRun
        ? 'Threat contained in dry run'
        : 'Threat contained — live enforcement active'
    : isExecuting
      ? isDryRun
        ? 'Dry-run containment in progress'
        : 'Executing live containment'
      : isDenied
        ? 'Containment held by operator'
        : approvalExpired
          ? 'Authorization expired'
          : 'Awaiting operator authorization'

  return (
    <AnimatePresence>
      {stage === 'blackout' && (
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          aria-labelledby="warden-heading"
          className="warden-screen absolute inset-x-0 top-0 z-20 overflow-x-hidden overflow-y-auto"
        >
          <header className="warden-header">
            <div className="warden-identity">
              <AlertOctagon aria-hidden="true" size={17} />
              <span className="flight-kicker">05 / Warden</span>
              <span className="warden-protocol">Blackout protocol</span>
            </div>
            <div className="flight-header-actions flex-wrap">
              {publicDemo && (
                <>
                  <span className="flight-kicker">Demo · Synthetic telemetry</span>
                  <button type="button" onClick={resetPublicDemo} className="flight-button">Reset demo</button>
                </>
              )}
              <button type="button" onClick={() => setStage('council')} className="flight-button">
                <ArrowLeft aria-hidden="true" size={14} /> Council
              </button>
            </div>
          </header>

          <div className="warden-workspace">
            {wardenDecision ? (
              <>
                <div className="warden-hero">
                  <div className="warden-reticle" aria-hidden="true">
                    <span className="warden-reticle-tag">Optical lock <span>●</span></span>
                    <span className="warden-reticle-index">WDN / 05</span>
                    <svg className="warden-reticle-grid" viewBox="0 0 600 210" preserveAspectRatio="none">
                      <path d="M33 105H567M300 16V194M100 101v8m50-8v8m50-8v8m200-8v8m50-8v8m50-8v8" />
                      <ellipse cx="300" cy="105" rx="234" ry="76" />
                      <ellipse cx="300" cy="105" rx="178" ry="63" strokeDasharray="2 6" />
                      <path d="M34 60V44h16m500 0h16v16M34 150v16h16m500 0h16v-16" className="warden-reticle-brackets" />
                    </svg>
                    <div className="warden-eye-reveal">
                      <VegaEye state="warden" wardenScan className="warden-eye" />
                    </div>
                    <span className="warden-sweep" />
                  </div>
                  <div className="warden-mode"><span aria-hidden="true" />{isDryRun ? 'Dry run · no live enforcement' : 'Live decision'}</div>
                  <h1 id="warden-heading" className="vega-warden-heading">VEGA has assumed control</h1>
                  <p role="status" className="warden-status" data-contained={isContained}>{containmentStatus}</p>
                </div>
                <dl className="warden-readout">
                  <div><dt>Target</dt><dd>{wardenDecision.trusted_target_ref}</dd></div>
                  <div><dt>Scope</dt><dd>{wardenDecision.scope}</dd></div>
                  <div><dt>Proposed action</dt><dd>{wardenDecision.proposed_action}</dd></div>
                </dl>
              </>
            ) : (
              <div className="warden-standby">
                <div className="flight-kicker">Containment gate</div>
                <h1 id="warden-heading">Warden on standby</h1>
                <p>No active SEV1 decision queued.</p>
              </div>
            )}

            {wardenDecision && (
              <div className="warden-detail-grid">
                {/* Left: Policy Gate & Authorization */}
                <div className="warden-detail">
                  <div className="warden-detail-bar">
                    <h2 className="warden-detail-heading">Policy gate <span>{wardenDecision.policy_id}</span></h2>
                    <span className="font-mono-tabular text-[10px] text-slate-400">
                      {wardenDecision.decision_id}
                    </span>
                  </div>

                  {/* Authorization Controls */}
                  <div className="warden-actions">
                    {awaitingApproval && (
                      <>
                        <button
                          type="button"
                          disabled={approvalDisabled}
                          onClick={() => vegaSource.authorizeContainment(wardenDecision.decision_id)}
                          className="flight-button warden-authorize"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          <span>
                            {isDryRun ? 'Authorize Containment (Dry-Run)' : 'Authorize Live Containment'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={approvalDisabled}
                          onClick={() => vegaSource.denyContainment(wardenDecision.decision_id)}
                          className="flight-button"
                        >
                          Hold / Deny
                        </button>
                      </>
                    )}

                    {isContained && (
                      <button
                        type="button"
                        onClick={() => setStage('panopticon')}
                        className="flight-button"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Back to topology</span>
                      </button>
                    )}
                  </div>
                  {requestPending && <p role="status" className="mt-2 text-xs text-slate-300">Submitting to Warden…</p>}
                  {awaitingApproval && offline && (
                    <p className="mt-2 text-xs text-amber-200">Reconnect to the live stream to respond to this decision.</p>
                  )}
                  {requestError && <p role="alert" className="mt-2 text-xs text-amber-200">{requestError}</p>}

                  <div className="mt-4 space-y-2">
                    {wardenDecision.policy_checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="flex items-start gap-2.5 border-t border-[#383330] py-2.5"
                      >
                        {chk.passed ? (
                          <VegaCoreMark
                            label="Passed"
                            className="mt-0.5 size-4.5 shrink-0 text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.55)]"
                          />
                        ) : (
                          <VegaCoreMark
                            label="Requires review"
                            className="mt-0.5 size-4.5 shrink-0 text-purple-400 drop-shadow-[0_0_6px_rgba(192,132,252,0.55)]"
                          />
                        )}
                        <div>
                          <div className="font-display text-xs text-slate-100">{chk.label}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{chk.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {wardenDecision.jev_decision && (
                    <div className="warden-jev mt-4 border border-[#443631] bg-[#201a19] p-3">
                      <div className="flex items-center justify-between font-mono-tabular text-[10px] text-purple-300 uppercase">
                        <span>Jev System One ({wardenDecision.jev_decision.model})</span>
                        <span>
                          {wardenDecision.jev_decision.available
                            ? `conf ${(wardenDecision.jev_decision.confidence * 100).toFixed(0)}%`
                            : 'UNAVAILABLE'}
                        </span>
                      </div>
                      {wardenDecision.jev_decision.available ? (
                        <div className="mt-2 flex flex-wrap gap-1.5 font-mono-tabular text-[10px]">
                          {Object.entries(wardenDecision.jev_decision.probabilities).map(([k, p]) => (
                            <span
                              key={k}
                              className={`rounded border px-1.5 py-0.5 ${
                                k === wardenDecision.jev_decision?.action_choice
                                  ? 'border-purple-400/60 bg-purple-500/20 text-purple-100'
                                  : 'border-slate-800 bg-slate-950/70 text-slate-400'
                              }`}
                            >
                              {k}: {(p * 100).toFixed(0)}%
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] text-amber-200">
                          {wardenDecision.jev_decision.error ?? 'Failed closed to human authorization.'}
                        </div>
                      )}
                    </div>
                  )}


                </div>

                {/* Right: Live Containment Audit Log */}
                <div className="warden-detail">
                  <div className="warden-detail-bar">
                    <h2 className="warden-detail-heading"><Terminal aria-hidden="true" className="size-3.5 text-red-400" /> Audit log</h2>
                    <span className="font-mono-tabular text-[10px] text-slate-400">
                      {awaitingApproval
                        ? approvalExpired ? 'EXPIRED' : 'PENDING APPROVAL'
                        : isDenied ? 'DENIED' : wardenDecision.approval_ref ?? 'APPROVED'}
                    </span>
                  </div>

                  <div className="warden-audit">
                    {wardenDecision.audit_log.map((entry) => {
                      const color =
                        entry.status === 'critical'
                          ? 'text-red-300'
                          : entry.status === 'ok'
                            ? 'text-emerald-300'
                            : entry.status === 'warn'
                              ? 'text-amber-300'
                              : 'text-sky-300'
                      return (
                        <motion.div
                          key={entry.id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="border-b border-[#383330] pb-2 last:border-none"
                        >
                          <div className="flex items-center gap-2 text-[10px] text-slate-500">
                            <span>{entry.timestamp}</span>
                            <span>•</span>
                            <span className="text-slate-300">{entry.actor}</span>
                          </div>
                          <div className={`mt-0.5 ${color}`}>{entry.message}</div>
                        </motion.div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
