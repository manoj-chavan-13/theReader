import { useEffect, useRef, useState } from 'react'
import shapes from './shapes.json'
import { path } from './path'
import { play } from '../sound'

const IVORY = [244, 234, 213], INK = [15, 26, 23]
const N = 420, REVEAL = 8, FADE = .7
const clamp = v => Math.min(1, Math.max(0, v))
const at = (t, a, b) => clamp((t - a) / (b - a))
const smooth = k => k * k * k * (k * (k * 6 - 15) + 10)
const out = k => 1 - (1 - k) ** 4
const spring = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2 // overshoots a little, then settles
const mix = (a, b, k) => a + (b - a) * k

// logo pixels -> stage units, centred on 0,0
const wordPt = ([x, y]) => [x - 302, y - 108]
const iconPt = ([x, y]) => [(x - 627) * 330 / 954, (y - 630) * 330 / 954]

// Evenly spaced points, so one outline can flow into another.
function resample(pts) {
  const len = pts.map((p, i) => Math.hypot(pts[(i + 1) % pts.length][0] - p[0], pts[(i + 1) % pts.length][1] - p[1]))
  const total = len.reduce((a, b) => a + b, 0)
  let i = 0, done = 0
  return Array.from({ length: N }, (_, n) => {
    const d = n / N * total
    while (done + len[i] < d && i < pts.length - 1) done += len[i++]
    const k = len[i] ? (d - done) / len[i] : 0, a = pts[i], b = pts[(i + 1) % pts.length]
    return [mix(a[0], b[0], k), mix(a[1], b[1], k)]
  })
}
// Rotate b's starting point so matching corners travel to each other.
function align(a, b) {
  const unit = p => {
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys)
    const w = Math.max(...xs) - x || 1, h = Math.max(...ys) - y || 1
    return p.map(q => [(q[0] - x) / w, (q[1] - y) / h])
  }
  const ua = unit(a), ub = unit(b)
  let best = 0, score = Infinity
  for (let s = 0; s < N; s++) {
    let sum = 0
    for (let i = 0; i < N; i++) sum += (ua[i][0] - ub[(i + s) % N][0]) ** 2 + (ua[i][1] - ub[(i + s) % N][1]) ** 2
    if (sum < score) { score = sum; best = s }
  }
  return b.map((_, i) => b[(i + best) % N])
}

const draw = rings => rings.map(r => 'M' + r.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z').join('')

// word letters 0-2 are "the", 3-4 are "re", 5-8 are "ader"
const ICON = [...shapes.icon.the, ...shapes.icon.re]
const LETTERS = [...shapes.word.the, ...shapes.word.reader].map((s, i) => {
  const source = [s.outer, ...s.holes].map(r => r.map(wordPt))
  const xs = source[0].map(p => p[0]), ys = source[0].map(p => p[1])
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  if (i >= 5) return { box, d: draw(source) }
  const rings = source.map(resample)
  const target = [ICON[i].outer, ...ICON[i].holes].map((r, j) => align(rings[j], resample(r.map(iconPt))))
  return { box, rings, target, d: draw(source) }
})
// when each letter leaves the floor: "r e a d e r" left to right, then "the"
const START = [2.75, 2.83, 2.91, 1.85, 1.93, 2.01, 2.09, 2.17, 2.25]
// the three opening lines, taken from the story on the home page
const LINES = [
  { text: 'Take a book.', from: 0, bg: '#0f1a17', ink: '#f4ead5' },
  { text: 'Sit down.', from: .55, bg: '#eebf58', ink: '#0f1a17' },
  { text: 'Read.', from: 1.1, bg: '#f4ead5', ink: '#0f1a17' },
]
// [time in seconds, sound, extra] for each moment of the animation
const CUES = [
  ...LINES.map(l => [l.from, 'card']),
  [1.6, 'swipe'],
  ...[...START].sort((a, b) => a - b).map((s, i) => [s, 'pop', i]),
  [3.15, 'impact'], [3.6, 'shine'], [4.65, 'swipe'], [5.1, 'gather'], [6.05, 'impact'], [6.4, 'shine'],
].sort((a, b) => a[0] - b[0])
const squash = (x, y, sx, sy) => `translate(${x} ${y}) scale(${sx} ${sy}) translate(${-x} ${-y})`

export default function Intro({ onDone }) {
  const root = useRef(null), skip = useRef(() => {}), done = useRef(onDone)
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  done.current = onDone

  useEffect(() => {
    const $ = name => [...root.current.querySelectorAll(`[data-${name}]`)]
    const fills = $('fill'), letters = $('letter'), tails = $('tail'), clips = $('clip'), rings = $('ring')
    const cards = $('card'), words = $('word')
    const [tile] = $('tile'), [shine] = $('shine'), [stage] = $('stage'), [camera] = $('camera'), [tagline] = $('tagline')
    let t = calm ? REVEAL - 1.2 : 0, last, raf, morphed = 0
    let cue = CUES.findIndex(c => c[0] >= t)
    if (cue < 0) cue = CUES.length

    function frame() {
      while (cue < CUES.length && t >= CUES[cue][0]) { const [, name, extra] = CUES[cue++]; play(name, 0, extra) }
      // opening lines: each card punches in, then all three slide away to uncover the stage
      LINES.forEach((line, i) => {
        const away = smooth(at(t, 1.6 + (2 - i) * .1, 2.15 + (2 - i) * .1))
        cards[i].style.visibility = t >= line.from && away < 1 ? 'visible' : 'hidden'
        cards[i].style.clipPath = `polygon(0 0, ${125 - away * 150}% 0, ${100 - away * 150}% 100%, 0 100%)`
        words[i].style.transform = `scale(${1 + .35 * (1 - out(at(t, line.from, line.from + .35))) + .06 * at(t, line.from, line.from + .9)})`
        // once the next card lands, this one is only a colour panel
        words[i].style.opacity = LINES[i + 1] && t >= LINES[i + 1].from ? 0 : at(t, line.from, line.from + .12)
      })

      const morph = smooth(at(t, 5.1, 6.1))
      LETTERS.forEach((l, i) => {
        const s = START[i], k = at(t, s, s + .55)
        const x = l.box.x + l.box.w / 2, floor = l.box.y + l.box.h
        // shoot up (or drop, for "the") stretched, then squash and settle on landing
        const wobble = Math.sin(at(t, s + .3, s + .8) * Math.PI * 2) * (1 - at(t, s + .3, s + .8)) * .16
        const stretch = (1 - out(k)) * .5 - wobble
        const lift = (i < 3 ? -130 : 150) * (1 - spring(k))
        let move = `translate(0 ${lift}) ${squash(x, floor, 1 - stretch * .5, 1 + stretch)}`
        let opacity = at(t, s, s + .1)
        if (i >= 5) { // "ader" is pulled back into "re"
          const gone = smooth(at(t, 4.65 + (8 - i) * .07, 5.2 + (8 - i) * .07))
          move = `translate(${(LETTERS[4].box.x - l.box.x) * gone} 0) ${move}`
          opacity *= 1 - gone
          tails[i - 5].style.display = gone ? 'none' : ''
        }
        letters[i].setAttribute('transform', move)
        letters[i].style.opacity = opacity
      })
      if (morph !== morphed) {
        morphed = morph
        LETTERS.slice(0, 5).forEach((l, i) => {
          const d = draw(l.rings.map((ring, j) => ring.map((p, n) => [mix(p[0], l.target[j][n][0], morph), mix(p[1], l.target[j][n][1], morph)])))
          fills[i].setAttribute('d', d); clips[i].setAttribute('d', d)
        })
      }
      const ink = smooth(at(t, 5.45, 6)), colour = `rgb(${IVORY.map((v, i) => Math.round(mix(v, INK[i], ink)))})`
      fills.forEach(f => { f.style.fill = colour })
      const grow = at(t, 5.25, 6.15)
      tile.setAttribute('transform', `scale(${grow ? spring(grow) : 0}) rotate(${-90 * (1 - out(grow))})`)

      // the tagline rises under the wordmark, then leaves before the icon forms
      const up = out(at(t, 3.45, 4.05)), down = smooth(at(t, 4.5, 4.9))
      tagline.style.opacity = up * (1 - down)
      tagline.setAttribute('transform', `translate(0 ${30 * (1 - up) + 20 * down})`)

      // impact: a ring bursts out when "the" lands, and again when the icon snaps together
      const hits = [3.15, 6.05]
      let shake = 0
      rings.forEach((ring, i) => {
        const k = at(t, hits[i], hits[i] + .7)
        ring.setAttribute('r', 90 + 330 * out(k))
        ring.style.opacity = k > 0 && k < 1 ? .7 * (1 - k) : 0
        ring.style.strokeWidth = 12 * (1 - k) + 1
        if (k > 0 && k < .5) shake = Math.sin(k * 40) * 6 * (1 - k * 2)
      })
      // the camera never quite stops: a slow push in, plus the shake
      camera.setAttribute('transform', `translate(0 ${shake}) scale(${.94 + .06 * out(at(t, 1.8, 4.6)) + .05 * at(t, 6.2, REVEAL)})`)

      // one band of light over the wordmark, another over the finished icon
      const second = t > 5, k = smooth(second ? at(t, 6.4, 7.3) : at(t, 3.6, 4.4))
      shine.setAttribute('x', mix(-420, 300, k))
      shine.style.opacity = k > 0 && k < 1 ? 1 : 0

      // hand over to the room: a plain fade onto its closed doors, which then open
      const gone = smooth(at(t, REVEAL, REVEAL + FADE))
      root.current.style.opacity = 1 - gone
      stage.style.opacity = 1 - at(t, REVEAL, REVEAL + FADE * .5)
      root.current.style.pointerEvents = gone ? 'none' : ''
    }
    function tick(now) {
      t += Math.min(.05, (now - (last ?? now)) / 1000); last = now
      frame()
      if (t >= REVEAL + FADE) done.current()
      else raf = requestAnimationFrame(tick)
    }
    skip.current = () => { cue = CUES.length; t = Math.max(t, REVEAL) }
    const esc = e => { if (e.key === 'Escape') skip.current() }
    addEventListener('keydown', esc)
    frame()
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', esc) }
  }, [calm])

  return (
    <div ref={root} className="intro">
      <svg data-stage viewBox="-290 -190 580 380" role="img" aria-label="the reader. A quiet shelf for every book.">
        <defs>
          <clipPath id="lettering">{LETTERS.slice(0, 5).map((l, i) => <path data-clip key={i} d={l.d} clipRule="evenodd" />)}{LETTERS.slice(5).map((l, i) => <path data-tail key={i} d={l.d} clipRule="evenodd" />)}</clipPath>
          <linearGradient id="light"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        </defs>
        <g data-camera>
          {[0, 1].map(i => <circle data-ring key={i} fill="none" stroke="#eebf58" opacity="0" />)}
          <rect data-tile x="-165" y="-165" width="330" height="330" rx="72" fill="#eebf58" transform="scale(0)" />
          {LETTERS.map((l, i) => <g data-letter key={i}><path data-fill d={l.d} fillRule="evenodd" fill="#f4ead5" /></g>)}
          <g clipPath="url(#lettering)"><g transform="skewX(-18)"><rect data-shine x="-420" y="-200" width="120" height="400" fill="url(#light)" opacity="0" /></g></g>
          <g data-tagline opacity="0"><text y="122" textAnchor="middle" fill="#eebf58" fontSize="30" fontStyle="italic" fontFamily="Newsreader, Georgia, serif">A quiet shelf for every book.</text></g>
        </g>
      </svg>
      {LINES.map((line, i) => (
        <div data-card key={i} className="intro-card" style={{ background: line.bg, color: line.ink, visibility: 'hidden' }} aria-hidden="true"><span data-word>{line.text}</span></div>
      ))}
      <button onClick={() => skip.current()} className="absolute bottom-5 right-5 z-10 rounded-full border border-white/25 bg-[#0f1a17] px-4 py-1.5 text-sm text-stone-200 hover:bg-[#24382f]">Skip intro</button>
    </div>
  )
}
