import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interpretDemoCommand, isWorkstation } from '../src/engine/demoShell.ts'

const command = (input) => interpretDemoCommand(input, 'vm-a')

test('only the exact fixture command triggers the synthetic incident', () => {
  assert.equal(command('  ./malicious-script ').kind, 'incident')
  for (const input of ['./malicious-script --help', './malicious-script; ls', 'bash ./malicious-script', 'ssh vm-a', '$(ls)']) {
    assert.deepEqual(command(input), { kind: 'output', text: 'command not found (try help)' })
  }
})

test('terminal supports a fixture listing and local controls', () => {
  assert.match(command('ls').text, /malicious-script/)
  assert.match(command('help').text, /clear, exit/)
  assert.equal(command('clear').kind, 'clear')
  assert.equal(command('exit').kind, 'exit')
  assert.equal(command(' ').kind, 'empty')
})

test('workstation eligibility is role-based and other VMs do not impersonate the incident host', () => {
  assert.equal(isWorkstation({ source_id: 'vm-new', role: 'Finance workstation' }), true)
  assert.equal(isWorkstation({ source_id: 'vm-b', role: 'CI Build Runner' }), false)
  assert.equal(isWorkstation({ source_id: 'vega-core', role: 'Workstation' }), false)
  assert.equal(interpretDemoCommand('ls', 'vm-new').text, 'demo-notes.txt')
  assert.equal(interpretDemoCommand('./malicious-script', 'vm-new').kind, 'output')
})
