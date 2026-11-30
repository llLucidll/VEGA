import { useEffect, useRef, useState, type FormEvent } from 'react'
import { interpretDemoCommand } from '../../engine/demoShell'
import { vegaSource } from '../../engine/sourceManager'
import { useVegaStore } from '../../store/useVegaStore'

const prompt = 'ubuntu@vm-a:~$'

export function DemoShell({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const commandInput = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const incidentStarted = useVegaStore((s) => s.scenarioId === 'sev1-exfil')

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
      commandInput.current?.focus()
    }
  }, [])

  useEffect(() => {
    const element = transcript.current
    if (element) element.scrollTop = element.scrollHeight
  }, [lines])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = interpretDemoCommand(input)
    setInput('')
    if (result.kind !== 'exit') commandInput.current?.focus()
    switch (result.kind) {
      case 'empty':
        return
      case 'clear':
        setLines([])
        return
      case 'exit':
        dialog.current?.close()
        return
      case 'incident': {
        const state = useVegaStore.getState()
        if (state.scenarioId !== 'sev1-exfil') {
          vegaSource.injectAnomaly()
          useVegaStore.getState().setStage('panopticon')
        }
        setLines((previous) => [...previous.slice(-98), `${prompt} ${input}`, 'Synthetic incident loaded. Close the shell to investigate.'])
        return
      }
      case 'output':
        setLines((previous) => [...previous.slice(-98), `${prompt} ${input}`, result.text])
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="demo-shell-title"
      onClose={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      className="fixed inset-0 m-auto w-[min(36rem,calc(100%-1.5rem))] rounded-xl border border-slate-700 bg-slate-950 p-0 text-slate-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <h2 id="demo-shell-title" className="font-semibold">vm-a · Simulated shell</h2>
        <button type="button" className="flight-button" onClick={() => dialog.current?.close()}>
          {incidentStarted ? 'Return to dashboard' : 'Close shell'}
        </button>
      </div>
      <div ref={transcript} role="log" aria-label="Terminal output" className="max-h-[40dvh] min-h-28 overflow-y-auto px-4 py-3 font-mono text-sm">
        <p className="mb-2 text-slate-400">No SSH connection. Try <code>ls</code>, then <code>./malicious-script</code> to load the synthetic incident.</p>
        {lines.map((line, index) => <div key={index} className="wrap-anywhere whitespace-pre-wrap">{line}</div>)}
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2 border-t border-slate-800 p-3 font-mono text-sm">
        <label htmlFor="demo-shell-input" className="text-emerald-300">{prompt}</label>
        <input
          ref={commandInput}
          id="demo-shell-input"
          aria-label="Demo command"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={160}
          className="min-w-24 flex-1 rounded border border-slate-700 px-2 py-1"
        />
        <button type="submit" className="flight-button">Run</button>
      </form>
    </dialog>
  )
}
