// Things you can touch: window, almari doors, clocks and the framed photos.
import * as THREE from 'three'
import { play } from '../sound'
import { roomNow, setRoomTime, shiftRoomTime, resetRoomTime, isTimeChanged, nightAt } from '../time'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const DAY = 864e5

export const interact = {
  setupTouch() {
    this.almariSwing = 1; this.shutter = 0; this.zk = 0; this.look = null
    this.windowUnit.userData.tap = 'window'
    this.deskClock.userData.tap = 'clock'
    this.photos.forEach((f, i) => {
      f.userData.tap = 'photo'; f.userData.live = true; f.userData.index = i
      f.userData.home = f.position.clone()
      const { w, h } = f.userData.size
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: Math.round(256 * h / w) })
      const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c)
      // dust settles over five days after the last proper clean
      const age = Math.min(1, (Date.now() - (+localStorage['dust:' + i] || 0)) / (5 * DAY))
      g.fillStyle = `rgba(176,164,140,${.6 * age})`; g.fillRect(0, 0, c.width, c.height)
      for (let n = 0; n < 2600 * age; n++) {
        g.fillStyle = `rgba(${n % 3 ? '214,204,180' : '90,80,64'},${Math.random() * .6})`
        g.fillRect(Math.random() * c.width, Math.random() * c.height, 2.5, 2.5)
      }
      const dust = new THREE.Mesh(new THREE.PlaneGeometry(w + .02, h + .02), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false }))
      dust.position.z = .027; f.add(dust)
      f.userData.dust = { g, c, tex, mesh: dust }
    })
  },

  aim(e) {
    const r = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), this.camera)
  },

  thing(e) {
    this.aim(e)
    const list = [this.windowUnit, this.almariClock, this.deskClock, ...this.photos, ...this.doors]
    let o = this.ray.intersectObjects(list, true)[0]?.object
    while (o && !o.userData.tap) o = o.parent
    if (!o) return null
    const at = o === this.windowUnit ? 0 : o === this.deskClock || o.userData.tap === 'photo' ? 2 : 1
    return Math.abs(this.p - at) < .15 ? o : null
  },

  tap(e) {
    const o = this.thing(e)
    if (!o) return
    const kind = o.userData.tap
    if (kind === 'door') this.toggleAlmari()
    else if (kind === 'window') this.viewWindow()
    else if (kind === 'clock') this.viewClock(o)
    else this.holdPhoto(o.userData.index)
  },

  report() {
    const l = this.look, d = roomNow(), pad = n => String(n).padStart(2, '0')
    this.on.look?.(l && { type: l.type, index: l.index, clean: l.clean, open: this.shutter > .5, time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, changed: isTimeChanged() })
    this.on.almari?.(this.almariSwing > .5)
  },

  async toggleAlmari(open = this.almariSwing < .5) {
    if (this.held) return
    const from = this.almariSwing
    await this.tween(700, k => { this.almariSwing = from + ((open ? 1 : 0) - from) * k }, 0, 'almari')
    this.report()
  },

  zoomTo(pos, target) {
    const k = this.zk, a = this.lookPos?.clone() || pos, b = this.lookTarget?.clone() || target
    this.lookPos = a.clone(); this.lookTarget = b.clone()
    return this.tween(700, t => { this.zk = k + (1 - k) * t; this.lookPos.lerpVectors(a, pos, t); this.lookTarget.lerpVectors(b, target, t) }, 0, 'zoom')
  },

  distanceFor(w, h) {
    const tan = Math.tan(THREE.MathUtils.degToRad(20))
    return Math.max(w / (2 * tan * this.camera.aspect), h / (2 * tan))
  },

  viewWindow() {
    this.look = { type: 'window' }; this.hover(null)
    const c = this.windowUnit.position
    this.zoomTo(V(c.x, c.y, c.z + this.distanceFor(1.35, 1.6)), c.clone())
    this.report()
  },

  async toggleWindow() {
    const from = this.shutter, to = from > .5 ? 0 : 1
    play(to ? 'glassOpen' : 'glassClose')
    await this.tween(900, k => { this.shutter = from + (to - from) * k; this.windowUnit.userData.leaves.forEach(l => { l.rotation.y = l.userData.side * this.shutter * 1.9 }) }, 0, 'shutter')
    this.report()
  },

  async viewClock(clock) {
    const almari = clock ? clock === this.almariClock : this.near === 1
    const c = almari ? this.almariClock : this.deskClock
    this.look = { type: 'clock' }; this.hover(null)
    if (almari) this.toggleAlmari(true)
    const at = c.getWorldPosition(V(0, 0, 0)).add(V(0, .128, 0))
    this.zoomTo(at.clone().add(V(0, .03, this.distanceFor(.34, .42))), at)
    this.report()
  },

  changeTime(change) {
    if (change.reset) resetRoomTime()
    else if (change.shift) shiftRoomTime(change.shift)
    else setRoomTime(...change.value.split(':').map(Number))
    play('set'); this.wake(); this.report()
  },

  async holdPhoto(i) {
    if (this.busy) return
    this.setBusy(true)
    if (this.look?.type === 'photo') await this.returnPhoto()
    const f = this.photos[i], { w, h } = f.userData.size
    this.look = { type: 'photo', index: i, clean: this.cleanness(f) }; this.hover(null); this.report()
    const dir = this.camera.getWorldDirection(V(0, 0, 0))
    const to = this.camera.position.clone().addScaledVector(dir, this.distanceFor(w * 1.35, h * 1.5))
    const from = f.position.clone(), q = f.quaternion.clone(), qb = this.camera.quaternion.clone()
    play('lift')
    await this.tween(600, k => { f.position.lerpVectors(from, to, k); f.quaternion.slerpQuaternions(q, qb, k) })
    this.setBusy(false)
  },

  async returnPhoto() {
    const f = this.photos[this.look.index], from = f.position.clone(), q = f.quaternion.clone(), up = new THREE.Quaternion()
    await this.tween(500, k => { f.position.lerpVectors(from, f.userData.home, k); f.quaternion.slerpQuaternions(q, up, k) })
    play('place')
  },

  cleanness(f) {
    const { g, c } = f.userData.dust, px = g.getImageData(0, 0, c.width, c.height).data
    let sum = 0, n = 0
    for (let i = 3; i < px.length; i += 4 * 37) { sum += px[i]; n++ }
    return Math.round(100 - Math.min(100, sum / n / 1.8))
  },

  wipe(e) {
    if (this.busy) return
    const f = this.photos[this.look.index], { g, c, tex, mesh } = f.userData.dust
    this.aim(e)
    const uv = this.ray.intersectObject(mesh)[0]?.uv
    if (!uv) return
    const x = uv.x * c.width, y = (1 - uv.y) * c.height
    const brush = g.createRadialGradient(x, y, 8, x, y, 34)
    brush.addColorStop(0, 'rgba(0,0,0,.9)'); brush.addColorStop(1, 'rgba(0,0,0,0)')
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = brush
    g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill()
    g.globalCompositeOperation = 'source-over'
    tex.needsUpdate = true; this.wake()
  },

  wiped() {
    const f = this.photos[this.look.index]
    this.look.clean = this.cleanness(f)
    if (this.look.clean >= 85) {
      const { g, c, tex } = f.userData.dust
      g.clearRect(0, 0, c.width, c.height); tex.needsUpdate = true
      this.look.clean = 100; localStorage['dust:' + this.look.index] = Date.now()
    }
    this.wake(); this.report()
  },

  async leave() {
    if (!this.look || this.busy) return
    if (this.look.type === 'photo') { this.setBusy(true); await this.returnPhoto(); this.setBusy(false) }
    this.look = null; this.report()
    const k = this.zk
    await this.tween(600, t => { this.zk = k * (1 - t) }, 0, 'zoom')
    this.lookPos = this.lookTarget = null
  },

  // day or night for the whole room, following the room clock
  daylight(hour) {
    const n = nightAt(hour), mix = (a, b) => a + (b - a) * n
    this.hemi.intensity = mix(1.35, .55); this.hemi.color.set('#fff0d8').lerp(new THREE.Color('#8fa3d0'), n)
    this.sun.intensity = mix(1.8, .3); this.sun.color.set('#ffe2b6').lerp(new THREE.Color('#9db4ff'), n)
    this.scene.environmentIntensity = mix(.35, .13)
    for (const m of this.glows) m.opacity = m.userData.base * mix(.5, 1.3)
    this.shadows = true
  },
}
