// Exact aliases for browser-only fixtures, never executable command text.
export function interpretDemoCommand(input: string) {
  switch (input.trim()) {
    case '':
      return { kind: 'empty' } as const
    case 'ls':
      return { kind: 'output', text: 'demo-notes.txt  malicious-script' } as const
    case 'help':
      return { kind: 'output', text: 'Commands: ls, ./malicious-script, clear, exit' } as const
    case 'clear':
      return { kind: 'clear' } as const
    case 'exit':
      return { kind: 'exit' } as const
    case './malicious-script':
      return { kind: 'incident' } as const
    default:
      return { kind: 'output', text: 'command not found (try help)' } as const
  }
}
