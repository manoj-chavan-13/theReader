// Every sound is made here with Web Audio, so there are no audio files to download.
// To change a sound, edit its recipe below. To change overall loudness, edit VOLUME.
const VOLUME = .7
let ctx, out, hiss
let muted = (() => { try { return localStorage.sound === 'off' } catch { return false } })()
const listeners = new Set()

function setup() {
  if (ctx) return ctx
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return null
  ctx = new Audio()
  const limit = ctx.createDynamicsCompressor()
  out = ctx.createGain(); out.gain.value = muted ? 0 : VOLUME
  out.connect(limit).connect(ctx.destination)
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = hiss.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return ctx
}

// volume shape: rise to `vol` in `attack` seconds, then die away by `dur`
function envelope(at, dur, vol, attack) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + attack)
  g.gain.exponentialRampToValueAtTime(.0001, at + dur)
  g.connect(out)
  return g
}
// filtered noise: paper, cloth, wood, air
function noise(at, dur, { f = 1000, to = f, q = 1, vol = .3, attack = .005, type = 'bandpass' } = {}) {
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
  src.buffer = hiss; src.loop = true
  filter.type = type; filter.Q.value = q
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + dur)
  src.connect(filter).connect(envelope(at, dur, vol, attack))
  src.start(at, Math.random()); src.stop(at + dur + .02)
}
// a pitched note: thumps, clicks, chimes, creaks
function tone(at, dur, { f = 440, to = f, vol = .2, attack = .004, type = 'sine' } = {}) {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(f, at); osc.frequency.exponentialRampToValueAtTime(to, at + dur)
  osc.connect(envelope(at, dur, vol, attack))
  osc.start(at); osc.stop(at + dur + .02)
}
const thump = (at, f, vol) => { tone(at, .16, { f, to: f * .5, vol }); noise(at, .07, { f: f * 4, vol: vol * .6, type: 'lowpass' }) }
const paper = (at, dur, vol) => {
  noise(at, dur, { f: 1800, to: 5200, q: .7, vol, attack: dur * .35 })
  for (let i = 0; i < 5; i++) noise(at + dur * (.15 + i * .13), .03, { f: 3000 + Math.random() * 3000, q: 2, vol: vol * .5 })
  noise(at + dur * .85, .08, { f: 900, vol: vol * .7, type: 'lowpass' })
}
const creak = (at, dur, f, vol) => {
  tone(at, dur, { f, to: f * 1.5, vol, attack: dur * .4, type: 'sawtooth' })
  for (let i = 0; i < 7; i++) noise(at + i * dur / 8, .035, { f: f * 7, q: 9, vol: vol * 3 })
}
const bell = (at, f, vol) => { tone(at, .9, { f, vol }); tone(at, .5, { f: f * 2.76, vol: vol * .25 }) }

const RECIPES = {
  click: t => { tone(t, .05, { f: 900, to: 500, vol: .12, type: 'triangle' }) },
  hover: t => { noise(t, .05, { f: 2400, q: 3, vol: .09 }) },
  page: t => { paper(t, .5, .28) },
  flutter: t => { paper(t, .22, .16) },
  slide: t => { noise(t, .2, { f: 700, to: 1500, q: 1.5, vol: .25, attack: .05 }) },
  lift: t => { noise(t, .36, { f: 300, to: 1100, q: .8, vol: .2, attack: .18 }) },
  place: t => { thump(t, 170, .25) },
  set: t => { thump(t, 110, .5); noise(t + .02, .1, { f: 2500, vol: .08 }) },
  cover: t => { creak(t, .25, 150, .025); paper(t + .15, .4, .15) },
  shut: t => { thump(t, 95, .55); noise(t, .12, { f: 1400, vol: .15 }) },
  chair: t => { creak(t + .05, .45, 95, .03) },
  door: t => { thump(t, 240, .2); creak(t + .12, 1.2, 120, .045); noise(t + .12, 1.4, { f: 300, to: 800, vol: .12, attack: .6 }) },
  glassOpen: t => { tone(t, .06, { f: 2100, vol: .1 }); creak(t + .05, .45, 260, .018) },
  glassClose: t => { creak(t, .3, 220, .015); thump(t + .3, 200, .2); tone(t + .3, .12, { f: 2600, vol: .07 }) },
  step: t => { thump(t, 80 + Math.random() * 25, .28); noise(t, .09, { f: 600, vol: .1 }) },
  basket: t => { thump(t, 130, .45); for (let i = 0; i < 6; i++) noise(t + i * .035, .04, { f: 1500 + Math.random() * 1500, q: 6, vol: .25 }) },
  chime: t => { [523, 659, 784, 1047].forEach((f, i) => bell(t + i * .13, f, .18)) },
  // opening animation
  card: t => { noise(t, .25, { f: 2500, to: 250, vol: .25, type: 'lowpass' }); thump(t + .03, 120, .4) },
  swipe: t => { noise(t, .55, { f: 400, to: 3500, q: 1.2, vol: .22, attack: .3 }) },
  pop: (t, n = 0) => { tone(t, .14, { f: 300 + n * 45, to: 600 + n * 90, vol: .18 }) },
  impact: t => { thump(t, 75, .7); noise(t, .7, { f: 3000, to: 200, vol: .18, type: 'lowpass' }) },
  gather: t => { noise(t, .9, { f: 250, to: 2500, q: 2, vol: .18, attack: .6 }) },
  shine: t => { [1568, 2093, 2637].forEach((f, i) => bell(t + i * .06, f, .06)) },
}

// Play a sound now, or `delay` seconds from now. Nothing is queued while audio is locked or muted.
export function play(name, delay = 0, extra) {
  if (muted || !setup() || ctx.state !== 'running') return
  RECIPES[name](ctx.currentTime + delay, extra)
}

// Footsteps for a walk lasting `ms`. Returns a function that cancels the steps not yet taken.
export function footsteps(ms) {
  const count = Math.max(1, Math.round(ms / 320))
  const timers = Array.from({ length: count }, (_, i) => setTimeout(() => play('step'), i * ms / count + 60))
  return () => timers.forEach(clearTimeout)
}

export const isMuted = () => muted
export function setMuted(value) {
  muted = value
  try { localStorage.sound = value ? 'off' : 'on' } catch { /* private mode */ }
  if (out) out.gain.value = value ? 0 : VOLUME
  if (!value) unlock()
  listeners.forEach(f => f(value))
}
export const onMute = f => { listeners.add(f); return () => listeners.delete(f) }

// Browsers keep audio locked until the person taps or presses a key.
export const unlock = () => (setup() && ctx.state !== 'running' ? ctx.resume().catch(() => {}) : Promise.resolve())
export const needsTap = () => !muted && !!setup() && ctx.state !== 'running'

// Unlock on the first gesture, and give every button a click.
export function listenForClicks() {
  const wake = () => { unlock() }
  const click = e => { const el = e.target.closest?.('button, label, select'); if (el && !el.disabled) unlock().then(() => play('click')) }
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); addEventListener('click', click, true)
  return () => { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); removeEventListener('click', click, true) }
}
