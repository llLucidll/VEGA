import type { MonitoredNode } from '../contracts/vega'

export function isWorkstation(node: Pick<MonitoredNode, 'source_id' | 'role'>) {
  return node.source_id.startsWith('vm-') && /\bworkstation\b/i.test(node.role)
}

// The incident fixture is authored for vm-a; other workstations have their own baseline listing.
export function interpretDemoCommand(input: string, host: string) {
  const hasIncidentFixture = host === 'vm-a'
  switch (input.trim()) {
    case '':
      return { kind: 'empty' } as const
    case 'ls':
      return { kind: 'output', text: hasIncidentFixture ? 'demo-notes.txt  malicious-script' : 'demo-notes.txt' } as const
    case 'help':
      return { kind: 'output', text: hasIncidentFixture ? 'Commands: ls, ./malicious-script, clear, exit' : 'Commands: ls, clear, exit' } as const
    case 'clear':
      return { kind: 'clear' } as const
    case 'exit':
      return { kind: 'exit' } as const
    case './malicious-script':
      return hasIncidentFixture
        ? { kind: 'incident' } as const
        : { kind: 'output', text: './malicious-script: No such file or directory' } as const
    default:
      return { kind: 'output', text: 'command not found (try help)' } as const
  }
}
