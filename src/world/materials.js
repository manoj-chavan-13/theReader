import { WORD } from '../brand/path'
// Every surface is drawn here on a canvas, so the room needs no photos or downloads.
import * as THREE from 'three'
import { nightAt } from '../time'

export function canvasTexture(w, h, draw, repeat) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}

let seed = 7
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const grain = (g, w, h, base, dark, light) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i++) {
    const y = rnd() * h, amp = 2 + rnd() * 7, phase = rnd() * 6
    g.strokeStyle = rnd() > .45 ? dark : light; g.globalAlpha = .08 + rnd() * .22; g.lineWidth = .5 + rnd() * 2.5
    g.beginPath()
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / (60 + amp * 9) + phase) * amp)
    g.stroke()
  }
  g.globalAlpha = 1
}

export const wood = (base, repeat = [1, 1]) => canvasTexture(512, 512, (g, w, h) => grain(g, w, h, base, '#1c0d04', '#e0b183'), repeat)

export const floorTexture = () => canvasTexture(1024, 1024, (g, w, h) => {
  const rows = 8, rh = h / rows
  for (let r = 0; r < rows; r++) {
    const offset = rnd() * w
    for (let k = -1; k < 2; k++) {
      g.save(); g.beginPath(); g.rect(offset + k * w / 2, r * rh, w / 2, rh); g.clip(); g.translate(0, r * rh)
      grain(g, w, rh, ['#8a5a34', '#7d4f2c', '#936239', '#83552f'][Math.floor(rnd() * 4)], '#2a1406', '#d9a875')
      g.restore()
      g.fillStyle = '#2a170a'; g.fillRect(offset + k * w / 2, r * rh, 3, rh)
    }
    g.fillStyle = '#2a170a'; g.fillRect(0, r * rh, w, 3)
  }
}, [14, 4])

export const plaster = color => canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > .5 ? '#ffffff' : '#000000'; g.globalAlpha = .025; g.fillRect(rnd() * w, rnd() * h, 2, 2) }
  g.globalAlpha = 1
}, [30, 6])

export const rugTexture = (a, b, c) => canvasTexture(1024, 640, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h)
  const frame = (inset, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.strokeRect(inset, inset, w - inset * 2, h - inset * 2) }
  frame(26, c, 22); frame(58, b, 8); frame(86, c, 4)
  g.fillStyle = b
  for (let x = 140; x < w - 100; x += 96) for (let y = 140; y < h - 100; y += 90) {
    g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 20, y); g.lineTo(x, y + 22); g.lineTo(x - 20, y); g.fill()
  }
  for (let i = 0; i < 14000; i++) { g.fillStyle = rnd() > .5 ? '#fff' : '#000'; g.globalAlpha = .05; g.fillRect(rnd() * w, rnd() * h, 3, 3) }
  g.globalAlpha = 1
})

// The window shows the real time of day: the sky is redrawn (a few times a minute at most)
// to match the hour on the clock, sliding through night, dawn, day and dusk.
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const lerpHex = (a, b, t) => '#' + hx(a).map((v, i) => Math.round(v + (hx(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
const SKY_KEYS = [ // [hour, top, upper-mid, lower-mid, bottom]
  [0, '#050814', '#0b1330', '#121c3a', '#182440'],
  [5, '#0b1030', '#1c1f45', '#33294e', '#4a3350'],
  [6.5, '#1d2b55', '#8a5f86', '#f0a36b', '#f7cf8d'],
  [9, '#2f5e96', '#6fa8d8', '#bfe0f0', '#eaf6ff'],
  [16, '#2f5e96', '#6fa8d8', '#bfe0f0', '#eaf6ff'],
  [17.5, '#1d2b55', '#8a5f86', '#f0a36b', '#f7cf8d'],
  [19, '#0b1030', '#2a2550', '#55406a', '#7a5468'],
  [24, '#050814', '#0b1330', '#121c3a', '#182440'],
]
const skyAt = hour => {
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1]
  for (let i = 0; i < SKY_KEYS.length - 1; i++) if (hour >= SKY_KEYS[i][0] && hour <= SKY_KEYS[i + 1][0]) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break }
  const k = (hour - a[0]) / ((b[0] - a[0]) || 1)
  return [1, 2, 3, 4].map(i => lerpHex(a[i], b[i], k))
}
export function skyTexture() {
  const w = 512, h = 640
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = c.getContext('2d')
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8
  const draw = (hour = new Date().getHours() + new Date().getMinutes() / 60) => {
    const g = ctx, [top, mid, low, bot] = skyAt(hour)
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, top); sky.addColorStop(.55, mid); sky.addColorStop(.8, low); sky.addColorStop(1, bot)
    g.fillStyle = sky; g.fillRect(0, 0, w, h)
    // how dark it is right now: 1 at midnight, 0 in daylight
    const night = nightAt(hour)
    let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647 // same stars and hills every redraw
    if (night > .08) {
      g.fillStyle = '#fff'
      for (let i = 0; i < 90; i++) { g.globalAlpha = rnd() * night; g.fillRect(rnd() * w, rnd() * h * .5, 2, 2) }
      g.globalAlpha = 1
    }
    // the sun by day, the moon by night, rising in the east (left) and setting in the west (right)
    const day = hour >= 6 && hour < 18
    const frac = day ? (hour - 6) / 12 : ((hour < 6 ? hour + 24 : hour) - 18) / 12
    const arc = Math.sin(frac * Math.PI)
    const sx = w * (.08 + .84 * frac), sy = h * (.62 - .46 * arc)
    g.fillStyle = day ? (arc < .35 ? '#ffd9a0' : '#fff3cf') : '#dfe6ff'
    g.globalAlpha = day ? 1 : .85
    g.beginPath(); g.arc(sx, sy, day ? 30 + arc * 8 : 22, 0, 7); g.fill(); g.globalAlpha = 1
    for (const [color, base] of [['#4a3a5c', .84], ['#261f36', .92]]) {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, h)
      for (let x = 0; x <= w; x += 32) g.lineTo(x, h * base - rnd() * 40)
      g.lineTo(w, h); g.fill()
    }
    // a lane of houses and trees; their windows light up after dusk
    g.fillStyle = night > .5 ? '#101a14' : '#4f7a45'; g.fillRect(0, h * .9, w, h * .1)
    for (const [x, hw, hh] of [[40, 90, 70], [190, 70, 95], [340, 110, 62]]) {
      const y = h * .93 - hh
      g.fillStyle = night > .5 ? '#1c1a24' : '#e3c9a0'; g.fillRect(x, y, hw, hh)
      g.fillStyle = night > .5 ? '#14101a' : '#a4503a'
      g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + hw / 2, y - 36); g.lineTo(x + hw + 10, y); g.fill()
      g.fillStyle = night > .4 ? '#ffd477' : '#4a6478'
      for (const dx of [.18, .62]) g.fillRect(x + hw * dx, y + 18, hw * .2, 22)
    }
    for (const x of [155, 295, 478]) {
      g.fillStyle = '#3b2a1c'; g.fillRect(x - 4, h * .86, 8, h * .07)
      g.fillStyle = night > .5 ? '#0d1f17' : '#2f6b3c'; g.beginPath(); g.arc(x, h * .84, 28, 0, 7); g.fill()
    }
    texture.needsUpdate = true
  }
  draw()
  return { texture, draw }
}

export const artTexture = (bg, ink, kind) => canvasTexture(384, 480, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  g.strokeStyle = g.fillStyle = ink; g.lineWidth = 5; g.lineCap = 'round'
  if (kind === 'fern') {
    g.beginPath(); g.moveTo(w / 2, h * .85); g.quadraticCurveTo(w * .42, h * .5, w * .56, h * .14); g.stroke()
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const t = i / 10, x = w / 2 + Math.sin(t * 3) * -14 + t * t * 26, y = h * (.78 - t * .65)
      g.beginPath(); g.ellipse(x + s * (38 - i * 3), y - 16, 36 - i * 2.6, 9, s * -.5, 0, 7); g.fill()
    }
  } else {
    g.beginPath(); g.arc(w / 2, h * .4, 90, 0, 7); g.fill()
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(50, h * .66 + i * 26); g.lineTo(w - 50, h * .66 + i * 26); g.stroke() }
  }
})

export const clockTexture = () => canvasTexture(256, 256, (g, w) => {
  g.fillStyle = '#f7f0dd'; g.fillRect(0, 0, w, w)
  g.translate(128, 128); g.fillStyle = g.strokeStyle = '#2b2118'
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * Math.PI * 2); g.fillRect(-1, -118, i % 5 ? 2 : 6, i % 5 ? 8 : 20); g.restore() }
  g.font = '600 24px Newsreader, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  for (const [t, x, y] of Array.from({ length: 12 }, (_, i) => [String(i + 1), Math.sin((i + 1) * Math.PI / 6) * 80, -Math.cos((i + 1) * Math.PI / 6) * 80])) g.fillText(t, x, y)
})

export const spineTexture = (title, color, fav) => canvasTexture(224, 768, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h)
  const shade = g.createLinearGradient(0, 0, w, 0)
  shade.addColorStop(0, 'rgba(0,0,0,.35)'); shade.addColorStop(.2, 'rgba(255,255,255,.08)'); shade.addColorStop(.8, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.35)')
  g.fillStyle = shade; g.fillRect(0, 0, w, h)
  g.fillStyle = '#f0d287'
  for (const y of [22, 38, h - 46, h - 30]) g.fillRect(10, y, w - 20, 6)
  if (fav) { g.fillStyle = '#ff5c74'; g.beginPath(); g.arc(w / 2, h - 80, 20, 0, 7); g.fill() }
  g.translate(w / 2, h / 2); g.rotate(Math.PI / 2)
  g.fillStyle = '#fffaf0'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const room = h - (fav ? 250 : 140)
  const font = size => { g.font = `700 ${size}px Newsreader, Georgia, serif` }
  const fit = text => {
    if (g.measureText(text).width <= room) return text
    while (text.length > 1 && g.measureText(text + '…').width > room) text = text.slice(0, -1)
    return text.trimEnd() + '…'
  }
  font(112)
  if (g.measureText(title).width <= room) return g.fillText(title, 0, 6)
  font(84)
  const words = title.split(/[\s_-]+/).filter(Boolean)
  let first = words.shift() || ''
  while (words.length && g.measureText(first + ' ' + words[0]).width <= room) first += ' ' + words.shift()
  if (!words.length) return g.fillText(fit(first), 0, 6)
  g.fillText(fit(first), 0, -44); g.fillText(fit(words.join(' ')), 0, 50)
})

export const backTexture = (title, color) => canvasTexture(384, 512, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#e8c87a'; g.lineWidth = 3; g.strokeRect(22, 22, w - 44, h - 44)
  g.fillStyle = '#fbf1d6'; g.font = 'italic 30px Newsreader, Georgia, serif'; g.textAlign = 'center'
  g.fillText(title.slice(0, 24), w / 2, h / 2)
})

export const edgeTexture = () => canvasTexture(128, 128, (g, w, h) => {
  g.fillStyle = '#f3ead4'; g.fillRect(0, 0, w, h)
  for (let x = 0; x < w; x += 4) { g.fillStyle = rnd() > .5 ? '#cdbf9f' : '#ded2b6'; g.fillRect(x, 0, 1, h) }
})

export function imageTexture(src) {
  const t = new THREE.Texture(new Image())
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  t.image.crossOrigin = 'anonymous' // so a real photo hosted elsewhere (e.g. the wall portraits) can be used as a texture
  t.ready = new Promise(res => {
    t.image.onload = () => { t.needsUpdate = true; res(t) }
    t.image.onerror = () => res(t)
  })
  t.image.src = src
  return t
}

export const glowTexture = () => canvasTexture(128, 128, g => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
})

export const doorTexture = () => canvasTexture(512, 512, (g, w, h) => {
  g.translate(w, 0); g.rotate(Math.PI / 2)
  grain(g, h, w, '#4d2c18', '#190b03', '#b98355')
})

export const plateTexture = () => canvasTexture(512, 256, (g, w, h) => {
  const brass = g.createLinearGradient(0, 0, w, h)
  brass.addColorStop(0, '#b98d42'); brass.addColorStop(.45, '#f0d492'); brass.addColorStop(1, '#a87c34')
  g.fillStyle = brass; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#5b3f15'; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32)
  g.fillStyle = '#35240b'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.save(); g.translate(w / 2 - 301 * .66, h * .41 - 105 * .66); g.scale(.66, .66); g.fill(new Path2D(WORD), 'evenodd'); g.restore()
  g.font = 'italic 34px Newsreader, Georgia, serif'; g.fillText('reading room', w / 2, h * .74)
})
