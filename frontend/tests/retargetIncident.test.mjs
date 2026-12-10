import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SEV1_EXFIL_SCENARIO } from '../src/data/scenarios.ts'
import { retargetIncident } from '../src/engine/retargetIncident.ts'

test('retargets evidence, decisions and the observer without changing the topology', () => {
  const fixture = SEV1_EXFIL_SCENARIO
  const scenario = retargetIncident(fixture, { source_id: 'vm-b', pseudonym: 'subj-108' })
  assert.equal(scenario.nodes, fixture.nodes)
  assert.equal(scenario.edges, fixture.edges)
  assert.deepEqual(scenario.councilSignal.signal.source_ids, ['vm-b', 'vm-c'])
  assert.deepEqual(scenario.councilSignal.signal.evidence_event_ids, fixture.councilSignal.signal.evidence_event_ids)
  assert.match(scenario.wardenDecision.decision.trusted_target_ref, /vm-b.*subj-108/)
  assert.match(scenario.observerPresets[0].answer, /vm-b.*subj-108/)
  const peerEvent = scenario.events.find(({ event }) => event.event_id === 'evt-1042-04').event
  assert.equal(peerEvent.payload.src, 'vm-b')
  assert.equal(peerEvent.payload.dst, 'vm-c:22')
  assert.equal(peerEvent.source_id, 'vm-c')
})
