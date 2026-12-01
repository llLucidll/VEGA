import { Lock, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import vegaCoreBlue from '../../assets/vega-core-idle.png'
import vegaCoreGreen from '../../assets/vega-core-alert.png'
import vegaCorePurple from '../../assets/vega-core-council.png'
import vegaCoreRed from '../../assets/vega-core-warden.png'
import type { MonitoredNode } from '../../contracts/vega'
import { angleDelta, drawGlobe, globeAnchors, globeFacing, globeMesh, globeRotation, type GlobePoint } from '../../engine/topologyGlobe'
import { particleBus } from '../../engine/particleBus'
import type { Point } from '../../engine/topologyLayout'
import { useVegaEyeState } from '../../store/useVegaEyeState'
import { publicDemo } from '../../engine/publicDemo'
import { useVegaStore } from '../../store/useVegaStore'
import { VegaEye } from '../layout/VegaEye'
import './topology-globe.css'

type CanvasDrag = { kind: 'orbit' | 'pan'; pointerId: number; start: Point; last: Point; moving: boolean }

const MIN_ZOOM = 50
const DEFAULT_ZOOM = 100
const MAX_ZOOM = 150
const ZOOM_STEP = 10

const CORE_ARTWORK = {
  idle: vegaCoreGreen,
  alert: vegaCoreBlue,
  investigating: vegaCorePurple,
  warden: vegaCoreRed,
}

export interface PanopticonHandle {
  recenter: () => void
}

export function PanopticonCanvas({ ref }: { ref: Ref<PanopticonHandle> }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const nodeElRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const pan = useRef({ x: 0, y: 0 })
  const orbitSeconds = useRef(0)
  const anchors = useRef(new Map<string, GlobePoint>())
  const surface = useRef(globeMesh(0))
  const orbit = useRef({ yaw: 0, pitch: 0 })

  const eyeState = useVegaEyeState()
  const wardenCore = eyeState === 'warden'
  const dataMode = useVegaStore((s) => s.dataMode)
  const wardenDecision = useVegaStore((s) => s.wardenDecision)
  const nodes = useVegaStore((s) => s.nodes)
  const stage = useVegaStore((s) => s.stage)
  const selectedNodeId = useVegaStore((s) => s.selectedNodeId)
  const selectNode = useVegaStore((s) => s.selectNode)
  const setStage = useVegaStore((s) => s.setStage)
  const [size, setSize] = useState({ width: 1280, height: 720 })

  useImperativeHandle(ref, () => ({
    recenter: () => {
      pan.current = { x: 0, y: 0 }
      orbit.current = { yaw: 0, pitch: 0 }
    },
  }), [])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      setSize({ width: el.clientWidth, height: el.clientHeight })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = containerRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    const frontCanvas = frontCanvasRef.current
    const frontCtx = frontCanvas?.getContext('2d')
    if (!el || !canvas || !ctx || !frontCanvas || !frontCtx) return

    if (!size.width || !size.height) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size.width * dpr
    canvas.height = size.height * dpr
    frontCanvas.width = canvas.width
    frontCanvas.height = canvas.height

    const origin = { x: size.width / 2, y: size.height / 2 }
    const camera = { x: 0, y: 0, zoom: useVegaStore.getState().zoomPercent / DEFAULT_ZOOM, panWeight: 1 }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const radius = Math.max(28, Math.min(size.width * .41, (size.height - 20) * .44))
    let hoverTarget: Point | null = null
    let hoveringNode = false
    let drag: CanvasDrag | null = null
    let suppressPointerClick = false
    const view = { ...orbit.current }
    const nudgeOrbit = (dx: number, dy: number) => {
      orbit.current.yaw = angleDelta(0, view.yaw + dx)
      orbit.current.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, view.pitch - dy))
      Object.assign(view, orbit.current)
    }
    let measuredNodes: MonitoredNode[] | undefined
    let positions = new Map<string, GlobePoint>()

    const canInteract = () => useVegaStore.getState().stage === 'panopticon'
    const movePan = (dx: number, dy: number) => {
      let limitX = size.width / (2 * camera.zoom)
      let limitY = size.height / (2 * camera.zoom)
      for (const { x, y } of positions.values()) {
        limitX = Math.max(limitX, Math.abs(x) + 64)
        limitY = Math.max(limitY, Math.abs(y) + 64)
      }
      pan.current.x = Math.max(-limitX, Math.min(limitX, pan.current.x + dx / camera.zoom))
      pan.current.y = Math.max(-limitY, Math.min(limitY, pan.current.y + dy / camera.zoom))
    }

    const onWheel = (event: WheelEvent) => {
      if (!canInteract() || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      if (drag) return
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1
      const horizontal = event.shiftKey && event.deltaX === 0
      movePan((horizontal ? event.deltaY : event.deltaX) * scale, horizontal ? 0 : event.deltaY * scale)
    }

    const localPoint = (event: PointerEvent): Point => {
      const rect = el.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }
    const getButton = (event: PointerEvent) =>
      event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || drag) return
      suppressPointerClick = false
      if (!canInteract()) return
      hoverTarget = null
      const point = localPoint(event)
      drag = { kind: event.shiftKey ? 'pan' : 'orbit', pointerId: event.pointerId, start: point, last: point, moving: false }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!canInteract()) return
      const point = localPoint(event)
      if (!drag) {
        hoveringNode = Boolean(getButton(event))
        hoverTarget = event.buttons === 0 && event.pointerType !== 'touch' && !hoveringNode ? point : null
        return
      }
      if (drag.pointerId !== event.pointerId) return
      if (!drag.moving) {
        if (Math.hypot(point.x - drag.start.x, point.y - drag.start.y) < 4) return
        el.setPointerCapture(event.pointerId)
        drag.moving = true
        suppressPointerClick = true
        el.dataset.dragging = 'true'
      }
      const dx = point.x - drag.last.x, dy = point.y - drag.last.y
      if (drag.kind === 'pan') movePan(-dx, -dy)
      else {
        const sensitivity = 1 / Math.max(48, radius * camera.zoom)
        nudgeOrbit(dx * sensitivity, dy * sensitivity)
      }
      drag.last = point
    }

    const endDrag = (pointerId: number) => {
      if (drag?.pointerId !== pointerId) return
      drag = null
      hoveringNode = false
      delete el.dataset.dragging
    }
    const onPointerEnd = (event: PointerEvent) => endDrag(event.pointerId)
    const onLostPointerCapture = (event: PointerEvent) => {
      if (event.target === el) endDrag(event.pointerId)
    }
    const onPointerLeave = (event: PointerEvent) => {
      hoveringNode = false
      hoverTarget = null
      if (drag && !el.hasPointerCapture(event.pointerId)) endDrag(event.pointerId)
    }
    const onClickCapture = (event: MouseEvent) => {
      // A moved card can still be under the release point. Don't inspect it on drop.
      if (!suppressPointerClick || event.detail === 0) return
      suppressPointerClick = false
      event.preventDefault()
      event.stopPropagation()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target !== el || !canInteract() || drag || event.altKey || event.ctrlKey || event.metaKey) return
      switch (event.key) {
        case 'ArrowLeft':
          if (event.shiftKey) movePan(-48, 0)
          else nudgeOrbit(-.24, 0)
          break
        case 'ArrowRight':
          if (event.shiftKey) movePan(48, 0)
          else nudgeOrbit(.24, 0)
          break
        case 'ArrowUp':
          if (event.shiftKey) movePan(0, -48)
          else nudgeOrbit(0, -.24)
          break
        case 'ArrowDown':
          if (event.shiftKey) movePan(0, 48)
          else nudgeOrbit(0, .24)
          break
        case 'Home':
          pan.current = { x: 0, y: 0 }
          orbit.current = { yaw: 0, pitch: 0 }
          Object.assign(view, orbit.current)
          break
        case '-': {
          const s = useVegaStore.getState()
          s.setZoomPercent(Math.max(MIN_ZOOM, s.zoomPercent - ZOOM_STEP))
          break
        }
        case '=':
        case '+': {
          const s = useVegaStore.getState()
          s.setZoomPercent(Math.min(MAX_ZOOM, s.zoomPercent + ZOOM_STEP))
          break
        }
        case '0':
          useVegaStore.getState().setZoomPercent(DEFAULT_ZOOM)
          break
        default:
          return
      }
      event.preventDefault()
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerleave', onPointerLeave)
    el.addEventListener('pointerup', onPointerEnd)
    el.addEventListener('pointercancel', onPointerEnd)
    el.addEventListener('lostpointercapture', onLostPointerCapture)
    el.addEventListener('keydown', onKeyDown)
    el.addEventListener('click', onClickCapture, true)

    let rafId = 0
    let lastTime = performance.now()
    let lastFocus: string | null = null
    let focusStartedAt = 0

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      const state = useVegaStore.getState()
      if (state.nodes !== measuredNodes && !drag) {
        const ids = state.nodes.map((node) => node.source_id)
        if (ids.length !== anchors.current.size || ids.some((id) => !anchors.current.has(id))) {
          surface.current = globeMesh(ids.filter((id) => id !== 'vega-core').length)
          anchors.current = globeAnchors(ids, surface.current.vertices)
        }
        measuredNodes = state.nodes
      }
      const isGhost = state.stage === 'ghost_protocol'
      const onOverview = state.stage === 'panopticon'
      const still = reducedMotion.matches
      const active = document.activeElement
      const holdView = drag !== null || (
        onOverview && (hoveringNode || (active instanceof HTMLElement && el.contains(active) && Boolean(active.dataset.nodeId) && active.matches(':focus-visible')))
      )
      if (!onOverview) {
        hoveringNode = false
        hoverTarget = null
      }
      const focusId =
        state.selectedNodeId ??
        state.findings.at(-1)?.source_id ??
        state.nodes.find((n) => n.source_id !== 'vega-core')?.source_id ??
        'vega-core'
      const focusAnchor = anchors.current.get(focusId)
      if (!still && onOverview && !holdView) orbitSeconds.current += dt
      if (!holdView) {
        const time = orbitSeconds.current
        const desired = isGhost && focusAnchor ? globeFacing(focusAnchor) : orbit.current
        const hoverYaw = hoverTarget ? (hoverTarget.x / size.width - .5) * .22 : 0
        const hoverPitch = hoverTarget ? (.5 - hoverTarget.y / size.height) * .16 : 0
        const yaw = desired.yaw + (!still && onOverview ? Math.sin(time * .36) * .12 + hoverYaw : 0)
        const pitch = desired.pitch + (isGhost && focusAnchor && focusId !== 'vega-core' ? -.4 : 0) + (!still && onOverview ? Math.sin(time * .29) * .075 + hoverPitch : 0)
        const ease = still ? 1 : 1 - Math.exp(-(isGhost ? 8 : 5) * dt)
        view.yaw = angleDelta(0, view.yaw + angleDelta(view.yaw, yaw) * ease)
        view.pitch += (pitch - view.pitch) * ease
      }
      const rotation = globeRotation(view.yaw, view.pitch)
      positions.clear()
      for (const [id, anchor] of anchors.current) {
        const p = rotation.project(anchor)
        positions.set(id, { x: p.x * radius, y: p.y * radius, z: p.z })
      }
      const focusPos = positions.get(focusId)
      const activeFocus = isGhost ? `${focusId}:${state.selectedEventId ?? ''}` : null
      if (activeFocus !== lastFocus) {
        focusStartedAt = now
        lastFocus = activeFocus
      }
      const focusProgress = reducedMotion.matches ? 1 : Math.min(1, (now - focusStartedAt) / 850)
      const narrow = window.innerWidth < 960
      const core = positions.get('vega-core')
      const dx = focusPos && core ? core.x - focusPos.x : 0
      const dy = focusPos && core ? core.y - focusPos.y : 0
      // Keep the hub and inspected endpoint in frame beside the evidence drawer.
      const contextZoom = Math.max(0.38, Math.min(1.24,
        Math.max(0, size.width - 410) / (Math.abs(dx) + 280),
        size.height / (Math.abs(dy) + 230),
      ))
      const targetZoom = isGhost ? (narrow ? 1.06 : contextZoom) : state.zoomPercent / DEFAULT_ZOOM
      const targetX = isGhost && focusPos ? focusPos.x + (narrow ? 0 : dx * 0.5 + 205 / targetZoom) : 0
      const mobileDrawerSpace = Math.max(0, Math.min(window.innerHeight * 0.42, size.height - 16))
      const targetY = isGhost && focusPos ? focusPos.y + (narrow ? mobileDrawerSpace / (2 * targetZoom) : dy * 0.5) : 0

      const lerp = reducedMotion.matches ? 1 : 1 - Math.exp(-6 * dt)
      camera.x += (targetX - camera.x) * lerp
      camera.y += (targetY - camera.y) * lerp
      if (!drag || isGhost) {
        camera.zoom += (targetZoom - camera.zoom) * (reducedMotion.matches ? 1 : lerp)
      }
      // Keep input responsive while smoothly blending into and out of node inspection.
      camera.panWeight += ((isGhost ? 0 : 1) - camera.panWeight) * lerp
      const cameraX = camera.x + pan.current.x * camera.panWeight
      const cameraY = camera.y + pan.current.y * camera.panWeight

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, size.width, size.height)

      origin.x = size.width / 2 - cameraX * camera.zoom
      origin.y = size.height / 2 - cameraY * camera.zoom
      const toScreen = (wx: number, wy: number) => ({
        sx: origin.x + wx * camera.zoom,
        sy: origin.y + wy * camera.zoom,
      })

      const mesh = surface.current.vertices.map(rotation.project)
      const segments = surface.current.segments
      drawGlobe(ctx, origin, radius * camera.zoom, mesh, segments, isGhost ? .29 : 1, false)
      frontCtx.save()
      frontCtx.scale(dpr, dpr)
      frontCtx.clearRect(0, 0, size.width, size.height)
      drawGlobe(frontCtx, origin, radius * camera.zoom, mesh, segments, isGhost ? .29 : 1, true)

      for (const node of state.nodes) {
        const p = positions.get(node.source_id)
        if (!p || node.source_id === 'vega-core') continue
        const visible = p.z >= 0
        const layer = visible ? frontCtx : ctx
        const { sx, sy } = toScreen(p.x, p.y)
        const alert = node.status === 'elevated' || node.status === 'compromised'
        layer.fillStyle = alert ? '#ff907d' : visible ? '#b6f1ff' : '#6991ae'
        layer.globalAlpha = (visible ? .95 : .48) * (isGhost && node.source_id !== focusId ? .42 : 1)
        layer.beginPath()
        layer.arc(sx, sy, visible ? 3.5 : 2.4, 0, Math.PI * 2)
        layer.fill()
        layer.globalAlpha = 1
      }
      frontCtx.restore()

      // Only these links represent real telemetry; the sphere is an orientation guide.
      const nodeStatus = new Map(state.nodes.map((node) => [node.source_id, node.status]))
      for (const edge of state.edges) {
        const p1 = positions.get(edge.from)
        const p2 = positions.get(edge.to)
        if (!p1 || !p2) continue
        const s1 = toScreen(p1.x, p1.y)
        const s2 = toScreen(p2.x, p2.y)

        const isIsolated = nodeStatus.get(edge.from) === 'isolated' || nodeStatus.get(edge.to) === 'isolated'
        const isPeerLink = edge.from !== 'vega-core' && edge.to !== 'vega-core'

        ctx.beginPath()
        ctx.moveTo(s1.sx, s1.sy)
        ctx.lineTo(s2.sx, s2.sy)

        const focusedEdge = isGhost && (edge.from === focusId || edge.to === focusId)
        ctx.globalAlpha = isGhost && !focusedEdge ? 0.22 : 1
        if (focusedEdge && !isIsolated) {
          ctx.strokeStyle = 'rgba(250, 184, 108, 0.88)'
          ctx.lineWidth = 1.6
        } else if (isIsolated) {
          ctx.strokeStyle = isPeerLink ? 'rgba(248, 113, 113, 0.45)' : 'rgba(100, 116, 139, 0.24)'
          ctx.setLineDash([5, 5])
          ctx.lineWidth = isPeerLink ? 1.4 : 1
        } else if (edge.anomalous) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)'
          ctx.lineWidth = 2
        } else if (isPeerLink) {
          ctx.strokeStyle = 'rgba(118, 219, 236, 0.64)'
          ctx.lineWidth = 1.6
        } else {
          ctx.strokeStyle = 'rgba(118, 219, 236, 0.28)'
          ctx.lineWidth = 1.1
        }
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = 1
        if (focusedEdge && !isIsolated && focusProgress < 1) {
          const [start, end] = edge.from === focusId ? [s1, s2] : [s2, s1]
          const pulse = 1 - (1 - focusProgress) ** 2
          const x = start.sx + (end.sx - start.sx) * pulse
          const y = start.sy + (end.sy - start.sy) * pulse
          ctx.beginPath()
          ctx.arc(x, y, 3, 0, Math.PI * 2)
          ctx.fillStyle = '#fff1d4'
          ctx.fill()
        }
      }

      // Draw expanding alert pulse rings on elevated/compromised nodes
      for (const node of state.nodes) {
        if (reducedMotion.matches || (isGhost && node.source_id !== focusId)) continue
        if (node.status !== 'elevated' && node.status !== 'compromised') continue
        const pos = positions.get(node.source_id)
        if (!pos) continue
        const s = toScreen(pos.x, pos.y)
        const phase = ((now / 1000) % 1.6) / 1.6
        const radius = (22 + phase * 54) * camera.zoom
        ctx.beginPath()
        ctx.arc(s.sx, s.sy, radius, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - phase) * 0.65})`
        ctx.lineWidth = 2
        ctx.stroke()
      }

      // Draw animated telemetry particles
      const particles = particleBus.step(dt)
      for (const p of particles) {
        if (reducedMotion.matches || (isGhost && p.from !== focusId && p.to !== focusId)) continue
        const p1 = positions.get(p.from)
        const p2 = positions.get(p.to)
        if (!p1 || !p2) continue
        const wx = p1.x + (p2.x - p1.x) * p.progress
        const wy = p1.y + (p2.y - p1.y) * p.progress
        const s = toScreen(wx, wy)

        const color = p.suspicious
          ? '#ef4444'
          : p.channel === 'file'
            ? '#38bdf8'
            : p.channel === 'network'
              ? '#22d3ee'
              : '#818cf8'

        ctx.save()
        ctx.beginPath()
        ctx.arc(s.sx, s.sy, p.suspicious ? 4.2 : 2.8, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.shadowColor = color
        ctx.shadowBlur = p.suspicious ? 16 : 10
        ctx.fill()
        ctx.restore()
      }

      ctx.restore()

      // Sync HTML node badge positions without React re-renders
      for (const node of state.nodes) {
        const el = nodeElRefs.current.get(node.source_id)
        const pos = positions.get(node.source_id)
        if (!el || !pos) continue
        const { sx, sy } = toScreen(pos.x, pos.y)
        const core = node.source_id === 'vega-core'
        const visible = core || pos.z >= 0
        const labelScale = core ? Math.min(1, camera.zoom) : .87 + Math.max(0, pos.z) * .13
        const right = sx < size.width - 140
        const offset = core ? '-50%' : right ? '9px' : 'calc(-100% - 9px)'
        const labelSide = right ? 'right' : 'left'
        if (!core && el.dataset.labelSide !== labelSide) el.dataset.labelSide = labelSide
        const transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(${offset}, -50%) scale(${labelScale.toFixed(3)})`
        if (el.style.transform !== transform) el.style.transform = transform
        const visibility = visible ? 'visible' : 'hidden'
        if (el.style.visibility !== visibility) el.style.visibility = visibility
      }

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)
    return () => {
      window.cancelAnimationFrame(rafId)
      if (drag) {
        const pointerId = drag.pointerId
        endDrag(pointerId)
        if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId)
      }
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerleave', onPointerLeave)
      el.removeEventListener('pointerup', onPointerEnd)
      el.removeEventListener('pointercancel', onPointerEnd)
      el.removeEventListener('lostpointercapture', onLostPointerCapture)
      el.removeEventListener('keydown', onKeyDown)
      el.removeEventListener('click', onClickCapture, true)
    }
  }, [size])

  const handleNodeClick = (node: MonitoredNode) => {
    if (!publicDemo && node.source_id === 'vega-core') return
    selectNode(node.source_id)
    if (stage === 'panopticon') {
      setStage('ghost_protocol')
    }
  }

  return (
    <div
      ref={containerRef}
      role="region"
      inert={stage === 'blackout'}
      aria-label="Topology canvas"
      aria-description="Drag or use arrow keys to rotate. Hold Shift to pan."
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight Home - = 0"
      tabIndex={0}
      className="topology-globe relative h-full w-full touch-none cursor-grab overflow-clip select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300 data-[dragging=true]:cursor-grabbing"
    >
      <canvas aria-hidden="true" ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas aria-hidden="true" ref={frontCanvasRef} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" />

      {/* No stacking context here: the front mesh sits above the hub, below endpoint labels. */}
      <div className="absolute inset-0">
        {nodes.map((node) => {
          const isCore = node.source_id === 'vega-core'
          const isSelected = selectedNodeId === node.source_id
          const isAlert = node.status === 'elevated' || node.status === 'compromised'
          const isIsolated = node.status === 'isolated'

          const ringClass = isCore
            ? 'vega-core'
            : isIsolated
              ? 'border-slate-600/70 bg-slate-950/90 text-slate-400'
              : isAlert
                ? 'border-red-500/90 bg-red-950/85 shadow-[0_0_26px_rgba(239,68,68,0.5)]'
                : isSelected
                  ? 'border-sky-300 bg-slate-900/95 shadow-[0_0_20px_rgba(56,189,248,0.35)]'
                  : 'border-slate-700/80 bg-slate-950/85 hover:border-sky-400/60'

          return (
            <button
              key={node.source_id}
              ref={(el) => {
                if (el) nodeElRefs.current.set(node.source_id, el)
                else nodeElRefs.current.delete(node.source_id)
              }}
              type="button"
              data-node-id={node.source_id}
              data-inspected={!isCore && isSelected && stage === 'ghost_protocol'}
              data-muted={!isSelected && stage === 'ghost_protocol'}
              data-alert={!isCore && isAlert}
              data-core-state={isCore ? eyeState : undefined}
              aria-disabled={(!publicDemo && isCore) || undefined}
              tabIndex={!publicDemo && isCore ? -1 : undefined}
              onClick={() => handleNodeClick(node)}
              className={`flight-node group invisible absolute top-0 left-0 flex items-center gap-2 border ${ringClass} ${
                isCore
                  ? 'size-52 cursor-default flex-col justify-center overflow-hidden rounded-full px-5 text-center transition-[background-color,border-color,box-shadow] motion-reduce:transition-none'
                  : `rounded-xl px-2.5 py-1.5 text-left transition-colors ${stage === 'panopticon' ? 'cursor-grab' : 'cursor-pointer'}`
              }`}
            >
              {isSelected && stage === 'ghost_protocol' && (
                <span className="node-swarm" data-core={isCore} aria-hidden="true">
                  <i /><i /><i />
                </span>
              )}
              {!isCore && isSelected && stage === 'ghost_protocol' && <span key={node.source_id} className="flight-lock" aria-hidden="true" />}
              {isCore && (
                <>
                  <img
                    src={CORE_ARTWORK[eyeState]}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className={`vega-core-spin pointer-events-none absolute inset-0 size-full scale-105 rounded-full object-cover select-none ${wardenCore ? 'opacity-90' : 'opacity-65'}`}
                  />
                  {!wardenCore && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(5,8,17,0.72)_0%,rgba(5,8,17,0.48)_58%,rgba(5,8,17,0.18)_100%)]"
                    />
                  )}
                </>
              )}

              {isCore ? (
                !wardenCore && (
                  <VegaEye
                    state={eyeState}
                    className="relative z-10 h-auto w-28 shrink-0 drop-shadow-[0_2px_8px_rgba(5,8,17,0.95)]"
                  />
                )
              ) : (
                <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-black/40">
                  {isIsolated ? (
                    <ShieldOff className="size-3.5 text-slate-400" />
                  ) : isAlert ? (
                    <ShieldAlert className="size-3.5 text-red-400" />
                  ) : (
                    <ShieldCheck className="size-3.5 text-sky-400" />
                  )}
                </div>
              )}

              <div className={`leading-tight ${isCore ? `${wardenCore ? 'absolute bottom-4' : 'relative'} z-10 drop-shadow-[0_1px_4px_rgba(5,8,17,0.95)]` : ''}`}>
                <div className={`flex items-center gap-1.5 ${isCore ? 'justify-center' : ''}`}>
                  <span
                    className={`text-slate-100 ${isCore ? 'font-display text-sm tracking-[0.06em] lowercase' : 'font-mono-tabular text-[11px] font-medium'}`}
                  >
                    {node.source_id}
                  </span>
                  {node.identity_sealed && (
                    <span
                      title="Employee identity sealed in separate Red Team store"
                      className="globe-identity inline-flex items-center gap-0.5 rounded bg-slate-800/90 px-1 py-0.5 font-mono-tabular text-[9px] text-slate-400"
                    >
                      <Lock className="h-2 w-2" />
                      {node.pseudonym}
                    </span>
                  )}
                </div>
                {!isCore && (
                  <div className="globe-node-role text-[10px] text-slate-400">
                    {isIsolated
                      ? dataMode === 'LIVE' && wardenDecision?.dry_run !== true
                        ? 'ISOLATED'
                        : 'ISOLATED (DRY-RUN)'
                      : node.role}
                  </div>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
