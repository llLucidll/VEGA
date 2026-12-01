export interface GlobePoint { x: number; y: number; z: number }
export const GLOBE_CENTER: GlobePoint = { x: 0, y: 0, z: 0 }
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

function sphere(count: number): GlobePoint[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - 2 * (i + .5) / count
    const r = Math.sqrt(1 - y * y)
    const angle = i * GOLDEN_ANGLE
    return { x: r * Math.cos(angle), y, z: r * Math.sin(angle) }
  })
}

export const GLOBE_VERTICES = sphere(104)
function globeSegments(vertices: readonly GlobePoint[]): [number, number][] {
  const limit = .395 * Math.sqrt(GLOBE_VERTICES.length / vertices.length)
  const cells = new Map<string, number[]>()
  const segments: [number, number][] = []
  vertices.forEach((a, i) => {
    const x = Math.floor(a.x / limit), y = Math.floor(a.y / limit), z = Math.floor(a.z / limit)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of cells.get(`${x + dx},${y + dy},${z + dz}`) ?? []) {
        const b = vertices[j]
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < limit) segments.push([j, i])
      }
    }
    const key = `${x},${y},${z}`
    const cell = cells.get(key)
    if (cell) cell.push(i)
    else cells.set(key, [i])
  })
  return segments
}

export const GLOBE_SEGMENTS = globeSegments(GLOBE_VERTICES)

export function globeMesh(endpointCount: number) {
  if (endpointCount <= GLOBE_VERTICES.length) return { vertices: GLOBE_VERTICES, segments: GLOBE_SEGMENTS }
  const vertices = sphere(endpointCount)
  return { vertices, segments: globeSegments(vertices) }
}

// Spread endpoints across both hemispheres. The hub alone sits inside the shell.
export function globeAnchors(ids: string[], candidates = globeMesh(ids.filter((id) => id !== 'vega-core').length).vertices): Map<string, GlobePoint> {
  const endpoints = ids.filter((id) => id !== 'vega-core').sort()
  const positions = new Map<string, GlobePoint>()
  if (ids.includes('vega-core')) positions.set('vega-core', GLOBE_CENTER)
  const distance = (a: GlobePoint, b: GlobePoint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
  const remaining = candidates.map((point) => ({ point, clearance: distance(point, GLOBE_CENTER) }))
  for (const id of endpoints) {
    let best = 0
    let score = -Infinity
    for (let i = 0; i < remaining.length; i++) {
      const { point, clearance } = remaining[i]
      const rank = clearance + .015 * point.z
      if (rank > score) { best = i; score = rank }
    }
    const picked = remaining.splice(best, 1)[0]
    if (!picked) break
    positions.set(id, picked.point)
    for (const item of remaining) item.clearance = Math.min(item.clearance, distance(item.point, picked.point))
  }
  return positions
}

/** Camera angles that bring an endpoint to the center of the near hemisphere. */
export function globeFacing(p: GlobePoint) {
  return { yaw: -Math.atan2(p.x, p.z), pitch: Math.atan2(p.y, Math.hypot(p.x, p.z)) }
}

export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/** Rigid 3D rotation. Positive camera depth faces the viewer. */
export function globeRotation(yaw: number, pitch: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  return {
    project(p: GlobePoint): GlobePoint {
      const z = p.z * cy - p.x * sy
      return { x: p.x * cy + p.z * sy, y: p.y * cp - z * sp, z: p.y * sp + z * cp }
    },
    unproject(p: GlobePoint): GlobePoint {
      const z = p.z * cp - p.y * sp
      return { x: p.x * cy - z * sy, y: p.y * cp + p.z * sp, z: p.x * sy + z * cy }
    },
  }
}

export function drawGlobe(ctx: CanvasRenderingContext2D, origin: { x: number; y: number }, radius: number, vertices: GlobePoint[], segments: readonly [number, number][], opacity: number, front: boolean) {
  const { x, y } = origin
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.translate(x, y)
  if (!front) {
    const glow = ctx.createRadialGradient(0, radius * .3, 0, 0, radius * .23, radius * 1.16)
    glow.addColorStop(0, '#226eaa51')
    glow.addColorStop(.7, '#226eaa17')
    glow.addColorStop(1, '#226eaa00')
    ctx.fillStyle = glow
    ctx.fillRect(-radius * 1.35, -radius * 1.1, radius * 2.7, radius * 2.7)
  }

  // Split silhouette-crossing segments at z=0 before compositing around the hub.
  {
    for (const [i, j] of segments) {
      let a = vertices[i], b = vertices[j]
      const aFront = a.z >= 0, bFront = b.z >= 0
      if (aFront !== front && bFront !== front) continue
      if (aFront !== bFront) {
        const t = a.z / (a.z - b.z)
        const cut = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 0 }
        if (aFront !== front) a = cut
        else b = cut
      }
      const depth = (a.z + b.z) / 2
      const rim = Math.max(0, (a.x + b.x - a.y - b.y) / 3)
      ctx.strokeStyle = front ? `rgba(190,227,252,${.34 + depth * .14 + rim * .28})` : `rgba(116,168,211,${.08 + (1 + depth) * .16})`
      ctx.lineWidth = front ? .85 : .7
      ctx.beginPath()
      ctx.moveTo(a.x * radius, a.y * radius)
      ctx.lineTo(b.x * radius, b.y * radius)
      ctx.stroke()
    }
    for (const p of vertices) {
      if ((p.z >= 0) !== front) continue
      ctx.fillStyle = front ? `rgba(220,241,254,${.56 + .39 * p.z})` : '#8ab4d267'
      ctx.beginPath()
      ctx.arc(p.x * radius, p.y * radius, front ? 1.35 + 1.1 * p.z : 1.15, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}
