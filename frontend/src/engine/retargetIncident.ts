import type { MonitoredNode, ScenarioDefinition } from '../contracts/vega'

// Rewrite only scenario values, never change the underlying topology or evidence IDs.
export function retargetIncident(scenario: ScenarioDefinition, host: Pick<MonitoredNode, 'source_id' | 'pseudonym'>): ScenarioDefinition {
  const replacements: Record<string, string> = {
    'vm-a': host.source_id,
    'subj-042': host.pseudonym,
    'vm-b': host.source_id === 'vm-b' ? 'vm-c' : 'vm-b',
  }
  const { nodes, edges, ...fixture } = scenario
  const tailored = JSON.parse(JSON.stringify(fixture, (_key, value: unknown) => (
    typeof value === 'string'
      ? value.replace(/\b(?:vm-a|vm-b|subj-042)\b/g, (token) => replacements[token])
      : value
  ))) as Omit<ScenarioDefinition, 'nodes' | 'edges'>
  return { ...tailored, nodes, edges }
}
