// Precompute a few frames once; the original SVG remains the fallback.
export function startFaviconRotation() {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!icon) return
  const original = icon.href
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const frames: string[] = []
  let tick: number | undefined

  const sync = () => {
    if (tick !== undefined) window.clearInterval(tick)
    tick = undefined
    if (document.hidden || motion.matches || !frames.length) {
      icon.href = original
      icon.type = 'image/svg+xml'
      return
    }
    let frame = 0
    icon.type = 'image/png'
    tick = window.setInterval(() => {
      icon.href = frames[frame++ % frames.length]
    }, 160)
  }

  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  const mark = new Image()
  mark.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    try {
      for (let i = 0; i < 12; i++) {
        ctx.clearRect(0, 0, 32, 32)
        ctx.fillStyle = '#0b1018'
        ctx.beginPath()
        ctx.roundRect(0, 0, 32, 32, 6)
        ctx.fill()
        ctx.save()
        ctx.translate(16, 16)
        ctx.rotate(i * Math.PI / 6)
        ctx.drawImage(mark, -13, -13, 26, 26)
        ctx.restore()
        frames.push(canvas.toDataURL('image/png'))
      }
    } catch {
      frames.length = 0
    }
    sync()
  }
  mark.src = original
}
