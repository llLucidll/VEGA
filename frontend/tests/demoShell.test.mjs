import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interpretDemoCommand } from '../src/engine/demoShell.ts'

test('only the exact fixture command triggers the synthetic incident', () => {
  assert.equal(interpretDemoCommand('  ./malicious-script ').kind, 'incident')
  for (const input of ['./malicious-script --help', './malicious-script; ls', 'bash ./malicious-script', 'ssh vm-a', '$(ls)']) {
    assert.deepEqual(interpretDemoCommand(input), { kind: 'output', text: 'command not found (try help)' })
  }
})

test('simulated terminal supports a fixture listing and local controls', () => {
  assert.match(interpretDemoCommand('ls').text, /malicious-script/)
  assert.match(interpretDemoCommand('help').text, /clear, exit/)
  assert.equal(interpretDemoCommand('clear').kind, 'clear')
  assert.equal(interpretDemoCommand('exit').kind, 'exit')
  assert.equal(interpretDemoCommand(' ').kind, 'empty')
})
