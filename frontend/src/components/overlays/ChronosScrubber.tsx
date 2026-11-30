import { AudioWaveform, ChevronDown, ChevronUp, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useVegaStore } from '../../store/useVegaStore'

export function ChronosScrubber() {
  const events = useVegaStore((s) => s.events)
  const chronosExpanded = useVegaStore((s) => s.chronosExpanded)
  const setChronosExpanded = useVegaStore((s) => s.setChronosExpanded)
  const chronosCursorIndex = useVegaStore((s) => s.chronosCursorIndex)
  const setChronosCursorIndex = useVegaStore((s) => s.setChronosCursorIndex)
  const selectNode = useVegaStore((s) => s.selectNode)

  const [replaying, setReplaying] = useState(false)

  const activeIndex =
    chronosCursorIndex !== null && chronosCursorIndex < events.length
      ? chronosCursorIndex
      : events.length > 0
        ? events.length - 1
        : null

  const activeEvent = activeIndex !== null ? events[activeIndex] : null
  const bars = useMemo(() => {
    const barCount = Math.min(events.length, 72)
    return Array.from({ length: barCount }, (_, i) => {
      const start = Math.floor(i * events.length / barCount)
      const end = Math.floor((i + 1) * events.length / barCount)
      const flagged = events.slice(start, end).findIndex((event) => event.suspicious)
      return { start, end, flagged: flagged >= 0, index: flagged < 0 ? start : start + flagged }
    })
  }, [events])

  useEffect(() => {
    if (!replaying || events.length === 0) return
    const id = window.setInterval(() => {
      const current = useVegaStore.getState().chronosCursorIndex ?? 0
      if (current >= events.length - 1) {
        setReplaying(false)
        return
      }
      setChronosCursorIndex(current + 1)
    }, 900)
    return () => window.clearInterval(id)
  }, [replaying, events.length, setChronosCursorIndex])

  return (
    <div className="flight-recorder fixed inset-x-0 bottom-0 z-30">
      <div className="overflow-hidden">
        <div className="flight-recorder-strip">
          <div className="flight-recorder-label">
            <AudioWaveform size={20} aria-hidden="true" />
            <div><div className="flight-kicker">04 / Chronos</div><strong>Flight recorder</strong></div>
          </div>
          <div className="flight-wave">
            {bars.map((bar) => (
              <button key={bar.start} type="button" tabIndex={-1}
                aria-label={`Event ${bar.index + 1}: ${events[bar.index].source_id} · ${events[bar.index].channel}${bar.flagged ? ' · Flagged' : ''}`}
                data-flagged={bar.flagged}
                data-active={activeIndex !== null && activeIndex >= bar.start && activeIndex < bar.end}
                onClick={() => {
                  setReplaying(false)
                  setChronosCursorIndex(bar.index)
                  setChronosExpanded(true)
                }}
              ><span /></button>
            ))}
          </div>
          <div className="flight-recorder-status" data-review={chronosCursorIndex !== null}>
            {chronosCursorIndex === null ? 'Following latest' : replaying ? 'Playing history' : 'Reviewing history'}
            <span>{events.length} events</span>
          </div>
          <button type="button" aria-expanded={chronosExpanded} className="flight-button" onClick={() => setChronosExpanded(!chronosExpanded)}>
            {chronosExpanded ? 'Close' : 'Timeline'}
            {chronosExpanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
          </button>
        </div>

        {/* Expanded Forensic Scrubber */}
        <AnimatePresence>
          {chronosExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flight-recorder-expanded overflow-y-auto border-t px-4 py-3"
            >
              {events.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400">
                  Waiting for telemetry events to populate Chronos…
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Controls + Slider */}
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setChronosCursorIndex(Math.max(0, (activeIndex ?? 0) - 1))
                        }
                        className="rounded border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-purple-400/50"
                        title="Previous event"
                      >
                        <SkipBack className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!replaying && (activeIndex ?? 0) >= events.length - 1) {
                            setChronosCursorIndex(0)
                          }
                          setReplaying(!replaying)
                        }}
                        className="flight-button"
                      >
                        {replaying ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                        <span>{replaying ? 'Pause' : 'Replay'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setChronosCursorIndex(
                            Math.min(events.length - 1, (activeIndex ?? 0) + 1),
                          )
                        }
                        className="rounded border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-purple-400/50"
                        title="Next event"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <input
                      type="range"
                      aria-label="Timeline event"
                      min={0}
                      max={Math.max(0, events.length - 1)}
                      value={activeIndex ?? 0}
                      onChange={(e) => {
                        setReplaying(false)
                        setChronosCursorIndex(Number(e.target.value))
                      }}
                      className="h-1.5 min-w-0 flex-1 cursor-pointer accent-amber-300"
                    />

                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {(activeIndex ?? 0) + 1} / {events.length}
                    </span>
                    {chronosCursorIndex !== null && <button type="button" className="flight-button" onClick={() => {
                      setReplaying(false)
                      setChronosCursorIndex(null)
                    }}>Latest</button>}
                  </div>

                  {/* Selected Event Forensic Card */}
                  {activeEvent && (
                    <motion.div
                      key={activeEvent.event_id}
                      initial={{ opacity: 0.65 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.2 }}
                      className={`flex flex-col justify-between gap-3 border p-3 md:flex-row md:items-center ${
                        activeEvent.suspicious
                          ? 'border-red-500/40 bg-red-950/20'
                          : 'border-slate-800 bg-slate-900/60'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px]">
                          <span className="font-bold text-white">{activeEvent.event_id}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">
                            {activeEvent.source_id}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-purple-300 uppercase">
                            {activeEvent.channel}
                          </span>
                          <span className="text-slate-400">{activeEvent.event_time}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-100">
                          {activeEvent.summary}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <code className="min-w-0 max-w-md truncate rounded bg-black/50 px-2.5 py-1 font-mono-tabular text-[10px] text-slate-300">
                          {JSON.stringify(activeEvent.payload)}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            selectNode(activeEvent.source_id)
                            useVegaStore.getState().setStage('ghost_protocol')
                            setChronosExpanded(false)
                          }}
                          className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-tabular text-[10px] text-slate-200 hover:border-sky-400/50"
                        >
                          Focus {activeEvent.source_id}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
