import assert from 'node:assert/strict'
import { test } from 'node:test'
import { angleDelta, globeAnchors, globeFacing, globeMesh, globeRotation, GLOBE_SEGMENTS, GLOBE_VERTICES } from '../src/engine/topologyGlobe.ts'

test('projection guide uses local segments on the unit sphere', () => {
  const connected = new Set()
  for (const [i, j] of GLOBE_SEGMENTS) {
    assert.ok(i < j)
    const a = GLOBE_VERTICES[i], b = GLOBE_VERTICES[j]
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .4)
    connected.add(i).add(j)
  }
  assert.equal(connected.size, GLOBE_VERTICES.length)
})

test('endpoint anchors are deterministic, unique, and leave the hub at the center', () => {
  for (const count of [11, 38, 39, 128]) {
    const ids = ['vega-core', ...Array.from({ length: count }, (_, i) => `vm-${i}`)]
    const points = globeAnchors(ids)
    assert.deepEqual(points, globeAnchors(ids.slice().reverse()))
    assert.deepEqual(points.get('vega-core'), { x: 0, y: 0, z: 0 })
    assert.equal(points.size, ids.length)
    const mesh = globeMesh(count)
    const anchors = globeAnchors(ids, mesh.vertices)
    for (const [id, point] of anchors) if (id !== 'vega-core') assert.ok(mesh.vertices.includes(point))
    assert.equal(new Set(points.values()).size, ids.length)
  }
})

test('endpoints occupy actual mesh vertices on both sides and rear endpoints rotate into view', () => {
  const endpoints = [...globeAnchors(Array.from({ length: 11 }, (_, i) => `vm-${i}`)).values()]
  assert.ok(endpoints.some((p) => p.z > .25))
  assert.ok(endpoints.some((p) => p.z < -.25))
  for (const p of endpoints) {
    assert.ok(GLOBE_VERTICES.includes(p))
    const { yaw, pitch } = globeFacing(p)
    const front = globeRotation(yaw, pitch).project(p)
    assert.ok(front.z > .999 && Math.abs(front.x) < 1e-10 && Math.abs(front.y) < 1e-10)
  }
  assert.ok(Math.abs(angleDelta(Math.PI - .1, -Math.PI + .1) - .2) < 1e-10)
})

test('camera rotation preserves a point under inverse rotation', () => {
  const rotation = globeRotation(.3, -.23)
  const view = rotation.project(GLOBE_VERTICES[17])
  const target = { x: view.x + .12, y: view.y - .18, z: view.z }
  const result = rotation.project(rotation.unproject(target))
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(result[axis] - target[axis]) < 1e-10)
})
