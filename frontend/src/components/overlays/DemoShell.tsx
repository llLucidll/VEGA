import { LoaderCircle, Terminal, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { interpretDemoCommand } from '../../engine/demoShell'
import { vegaSource } from '../../engine/sourceManager'
import { useVegaStore } from '../../store/useVegaStore'
import './demo-shell.css'

export function DemoShell({ host, onClose }: { host: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const commandInput = useRef<HTMLInputElement>(null)
  const [connected, setConnected] = useState(false)
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const prompt = `ubuntu@${host}:~$`

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    const timer = window.setTimeout(() => setConnected(true), 1000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (connected) commandInput.current?.focus()
  }, [connected])

  useEffect(() => {
    const element = transcript.current
    if (element) element.scrollTop = element.scrollHeight
  }, [lines])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = interpretDemoCommand(input, host)
    setInput('')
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
        setLines((previous) => [...previous.slice(-98), `${prompt} ${input}`, 'Process exited.'])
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
      className="demo-shell"
    >
      <header className="demo-shell-titlebar">
        <Terminal size={16} aria-hidden="true" />
        <h2 id="demo-shell-title">ssh ubuntu@{host}</h2>
        <button type="button" className="demo-shell-close" aria-label="Close terminal" onClick={() => dialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      {!connected ? (
        <div className="demo-shell-buffer" role="status">
          <LoaderCircle className="demo-shell-spinner" size={16} aria-hidden="true" />
          SSHing into {host}…
        </div>
      ) : (
        <>
          <div ref={transcript} role="log" aria-label="Terminal output" className="demo-shell-buffer">
            <p className="demo-shell-hint">Ubuntu · Type <code>help</code> for available commands.</p>
            {lines.map((line, index) => <div key={index}>{line}</div>)}
          </div>
          <form onSubmit={submit} className="demo-shell-prompt">
            <label htmlFor="demo-shell-input">{prompt}</label>
            <input
              ref={commandInput}
              id="demo-shell-input"
              aria-label="Terminal command"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={160}
              enterKeyHint="go"
            />
          </form>
        </>
      )}
    </dialog>
  )
}
