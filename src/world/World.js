// The room. The camera walks sideways: entrance (0) → almari (1) → reading desk (2).
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import * as P from './props'
import { floorTexture, plaster } from './materials'
import { Book } from './book'
import { interact } from './interact'
import { roomNow } from '../time'
import { play, footsteps } from '../sound'

const X = [0, 7, 14]
export const LAST = 2
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
const smooth = THREE.MathUtils.smoothstep
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const turn = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...x), V(...y), V(...z)))
const STANDING = new THREE.Quaternion()
const FACING = turn([0, 0, 1], [0, 1, 0], [-1, 0, 0])   // front cover toward the viewer
const FLAT = turn([0, 1, 0], [0, 0, -1], [-1, 0, 0])    // lying on the desk, cover up
const OPEN = -Math.PI + .03

export class World {
  constructor(canvas, events) {
    this.canvas = canvas; this.on = events
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.full = this.ratio = Math.min(devicePixelRatio, 2); r.setPixelRatio(this.ratio)
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05
    const scene = this.scene = new THREE.Scene()
    scene.background = new THREE.Color('#14201d')
    const pmrem = new THREE.PMREMGenerator(r)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
    scene.environmentIntensity = .35
    pmrem.dispose()
    this.camera = new THREE.PerspectiveCamera(40, 1, .1, 40)
    this.M = P.materials()
    this.books = new Map(); this.tweens = new Set()
    this.p = 0; this.target = 0; this.intro = 0; this.until = 0; this.slow = 0
    this.ray = new THREE.Raycaster()
    this.filter = { query: '', fav: false, sort: 'recent' }
    this.shelfPage = 0; this.doors = []; this.near = null
    this.glows = []
    this.lights()
    this.room()
    this.setupTouch()
    this.resize()
    this.listen()
    this.door()
    this.run(true)
  }

  lights() {
    this.hemi = new THREE.HemisphereLight('#fff0d8', '#3a2616', 1.35); this.scene.add(this.hemi)
    // one fixed sun for the whole room, so shadows are only redrawn when something moves
    const sun = this.sun = new THREE.DirectionalLight('#ffe2b6', 1.8)
    sun.position.set(4, 5, 4); sun.target.position.set(7, .5, -.6)
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .025
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 4, bottom: -4, near: .5, far: 18 })
    this.scene.add(sun, sun.target)
  }

  put(object, x, y, z, ry = 0, parent = this.into || this.scene) { object.position.set(x, y, z); object.rotation.y = ry; parent.add(object); return object }

  room() {
    const { M } = this, scene = this.still = new THREE.Group()
    this.scene.add(scene)
    this.into = scene
    const flat = (w, h, material) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.receiveShadow = true; scene.add(m); return m }
    const floor = flat(60, 16, P.matte('#ffffff', { map: floorTexture() })); floor.rotation.x = -Math.PI / 2; floor.position.set(7, 0, 6)
    flat(60, 14, P.matte('#ffffff', { map: plaster('#2c4a42') })).position.set(7, 7, -1.2)
    P.box(60, .92, .04, P.matte('#e6d9bd'), 7, .46, -1.18, scene)
    P.box(60, .05, .09, M.walnut, 7, .945, -1.15, scene)
    P.box(60, .13, .07, M.walnutDark, 7, .065, -1.16, scene)
    for (let x = -9; x < 24; x += .7) { // wall panel mouldings
      P.box(.5, .035, .02, M.cream, x, .74, -1.155, scene); P.box(.5, .035, .02, M.cream, x, .27, -1.155, scene)
      for (const s of [-.25, .25]) P.box(.035, .47, .02, M.cream, x + s, .505, -1.155, scene)
    }

    // entrance: reading corner
    this.put(P.rug(2.9, 1.9, ['#7c2f28', '#d9a441', '#efe1c0']), .55, .006, .05)
    const windowUnit = this.windowUnit = this.put(P.windowUnit(M), .15, 1.95, -1.18)
    this.sky = windowUnit.userData.sky
    this.curtain = windowUnit.userData.curtain
    this.put(P.armchair(M), .35, 0, -.35, -.3)
    this.put(P.floorLamp(M), -.55, 0, -.75)
    this.put(P.sideTable(M), 1.15, 0, -.25)
    this.put(P.stack(M, 3), 1.1, .57, -.27, .3)
    this.put(P.mug(M, '#c8553d'), 1.29, .57, -.14, -.6)
    this.put(P.fern(M), 1.42, 1.72, -1.16)
    this.put(P.sunPrint(M), 1.95, 1.45, -1.16)
    this.put(P.plant(M, 2), -1.15, 0, -.7)

    // the walk between the stations
    for (const [x, kind] of [[3.5, 0], [10.5, 1]]) {
      for (const s of [-1.15, 1.15]) { P.cyl(.09, .09, 2.9, M.cream, x + s, 1.45, -1.05, scene); P.box(.25, .12, .25, M.cream, x + s, .06, -1.05, scene, .02) }
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.15, .085, 12, 48, Math.PI), M.cream)
      arch.position.set(x, 2.9, -1.05); arch.castShadow = true; scene.add(arch)
      this.put(P.sideTable(M), x, 0, -.8)
      this.put(kind ? P.globe(M) : P.vase(M), x, .57, -.8)
      this.put(kind ? P.sunPrint(M, .6, .76) : P.fern(M, .66, .84), x, 1.75, -1.16)
      this.put(P.plant(M, 2.3), x + (kind ? -.75 : .75), 0, -.75)
      this.put(P.rug(2.4, .9, ['#20362f', '#c89b4e', '#e9dcc0']), x, .006, .2)
    }

    // reading desk
    this.put(P.rug(3.2, 2.1, ['#233f5a', '#d9a441', '#efe1c0']), X[2], .006, .15)
    this.put(P.desk(M), X[2], 0, -.25)
    const top = P.DESK_TOP
    this.put(P.chair(M), X[2] - .95, 0, .72, -.55)
    this.put(P.bankerLamp(M), X[2] - .66, top, -.5, .35)
    this.put(P.mug(M), X[2] + .62, top, -.03, -.4)
    this.put(P.glasses(M), X[2] + .6, top, .14, -.5)
    this.put(P.pencilCup(M), X[2] + .5, top, -.52)
    this.deskClock = this.put(P.clock(M), X[2] + .2, top, -.56)
    this.put(P.stack(M, 4), X[2] + .8, top, -.42, -.2)
    this.put(P.plant(M, .85), X[2] - .92, top, -.3)
    this.photos = [
    this.put(P.ambedkarPortrait(M, .3, .4), X[2] - .63, 1.72, -1.16),
    this.put(P.phulePortrait(M, .3, .4), X[2] - .3, 1.72, -1.16),
    this.put(P.shivajiPortrait(M, .3, .4), X[2] + .03, 1.72, -1.16),
    ]
    P.box(1.05, .045, .24, M.walnut, X[2] + .85, 1.6, -1.07, scene)
    this.put(P.vase(M, '#b4623f'), X[2] + .5, 1.62, -1.07)
    this.put(P.globe(M), X[2] + .95, 1.62, -1.07)
    this.put(P.plant(M, .8), X[2] + 1.25, 1.62, -1.07)

    // warm light around the lamps and above the furniture
    const shine = (w, h, x, y, z, o, flatOn) => { const m = this.put(P.glow(w, h, '#ffb861', o), x, y, z, 0, scene); if (flatOn) m.rotation.x = -Math.PI / 2; m.material.userData.base ??= m.material.opacity; this.glows.push(m.material) }
    shine(1.9, 2.1, -.55, 1.55, -1.13, .55); shine(1.8, 1.4, -.45, .02, -.55, .35, true)
    shine(1.5, 1.2, X[2] - .66, 1.15, -1.13, .5); shine(1, .75, X[2] - .5, P.DESK_TOP + .006, -.3, .35, true)
    for (const x of [3.5, 10.5]) shine(2, 2.2, x, 1.9, -1.13, .28)
    shine(3.4, 2.8, X[1], 1.7, -1.14, .3)
    this.into = null
    this.photos.forEach(f => { f.userData.live = true })
    P.merge(scene)
  }



  // The almari is rebuilt when the screen changes between wide and tall.
  buildAlmari(tall) {
    if (this.tall === tall) return
    this.tall = tall
    if (this.almari) { this.scene.remove(this.almari); this.almari.traverse(o => o.geometry?.dispose()) }
    const { M } = this, g = this.almari = new THREE.Group()
    const W = tall ? 1.3 : 2.4, rows = tall ? 4 : 3, gap = .5, base = .42, H = base + rows * gap + .34, D = .42
    this.spec = { W, H, rows, gap, base }
    g.position.set(X[1], 0, -.9); this.scene.add(g)
    P.box(W + .1, H, .03, M.walnutDark, 0, H / 2 + .08, -D / 2, g)
    for (const s of [-1, 1]) {
      P.box(.07, H, D + .03, M.walnut, s * (W / 2 + .035), H / 2 + .08, 0, g)
      P.cyl(.05, .03, .1, M.walnutDark, s * (W / 2 - .02), .05, D / 2 - .06, g)
    }
    for (const [y, extra] of [[.1, 0], [H + .08, .12]]) P.box(W + .16 + extra, .07, D + .08 + extra, M.walnut, 0, y, 0, g, .02)
    for (let i = 0; i <= rows; i++) {
      const y = base + i * gap
      P.box(W, .035, D, M.oak, 0, y - .0175, 0, g)
      P.box(W, .012, .012, M.brass, 0, y - .0175, D / 2 + .004, g)
    }
    P.box(W - .04, base - .18, .03, M.walnut, 0, (base + .1) / 2, D / 2 - .03, g)
    for (const x of [-W / 4, W / 4]) P.ball(.024, M.brass, x, (base + .1) / 2, D / 2, g)
    // things that live in the almari: top compartment and the end of each shelf
    const top = base + rows * gap
    this.put(P.plant(M, .72), -W / 2 + .14, top, 0, 0, g)
    this.almariClock = this.put(P.clock(M), 0, top, .02, 0, g)
    this.almariClock.userData.tap = 'clock'
    this.put(P.vase(M, '#35606a'), W / 2 - .14, top, 0, 0, g)
    if (!tall) { this.put(P.globe(M), -.55, top, 0, 0, g); this.put(P.stack(M, 3), .58, top, 0, .2, g) }
    const ends = [P.vase(M), P.pencilCup(M), P.plant(M, .65), P.mug(M, '#35606a')]
    for (let i = 0; i < rows; i++) this.put(ends[(i + 1) % ends.length], W / 2 - .13, base + i * gap, 0, 0, g)
    // glass doors
    this.doors = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * (W / 2 + .03), 0, D / 2 + .03); g.add(pivot)
      const w = W / 2 + .025, h = H - .1, y = H / 2 + .09, cx = -s * w / 2
      for (const x of [cx - w / 2 + .03, cx + w / 2 - .03]) P.box(.055, h, .03, M.walnut, x, y, 0, pivot)
      for (const yy of [y - h / 2 + .03, y + h / 2 - .03]) P.box(w - .08, .055, .03, M.walnut, cx, yy, 0, pivot)
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - .1, h - .1), M.glass); glass.position.set(cx, y, 0); pivot.add(glass)
      P.box(.022, .13, .03, M.brass, -s * (w - .06), y, .03, pivot)
      pivot.userData.side = s; pivot.userData.live = true; pivot.userData.tap = 'door'
      return pivot
    })
    this.basket ||= P.basket(M)
    P.merge(g)
    this.doors.forEach(d => { d.userData.live = true; d.traverse(o => { o.castShadow = false }); P.merge(d) })
    if (!this.basket.userData.merged) { P.merge(this.basket); this.basket.userData.merged = true }
    this.put(this.basket, X[1] + (tall ? .42 : W / 2 + .34), 0, tall ? .1 : -.35)
  }

  get perShelf() { return this.tall ? 6 : 13 }
  get capacity() { return this.perShelf * this.spec.rows }

  // Keep the 3D books in step with the saved ones.
  setBooks(list, filter = this.filter) {
    this.data = list; this.filter = filter
    this.wake()
    const ids = new Set(list.map(b => b.id))
    for (const [id, book] of this.books) if (!ids.has(id)) { this.scene.remove(book.group); book.dispose(); this.books.delete(id); if (this.held === book) this.held = null }
    const fresh = []
    for (const data of list) {
      let book = this.books.get(data.id)
      if (!book) { book = new Book(data); this.books.set(data.id, book); this.scene.add(book.group); fresh.push(book) }
      else book.paint(data)
      book.data = data
    }
    this.arrange(this.loaded ? fresh : [])
    if (this.loaded) fresh.slice(0, 8).forEach((_, i) => play('place', .55 + i * .07))
    this.loaded = true
  }

  matches(b) { const f = this.filter; return (!f.fav || b.fav) && b.title.toLowerCase().includes(f.query.toLowerCase()) }

  arrange(fresh = []) {
    this.wake()
    const byTitle = this.filter.sort === 'title'
    const list = [...this.data].sort((a, b) => byTitle ? a.title.localeCompare(b.title) : (b.opened || b.added) - (a.opened || a.added))
    const shown = list.filter(b => this.matches(b)), rest = list.filter(b => !this.matches(b)), order = [...shown, ...rest]
    const pages = Math.max(1, Math.ceil(order.length / this.capacity))
    this.shelfPage = Math.min(this.shelfPage, pages - 1)
    this.on.shelf({ page: this.shelfPage, pages, matches: shown.length })
    const { W, rows, gap, base } = this.spec, x = [], filtering = shown.length !== order.length
    const pageStart = this.shelfPage * this.capacity
    // a book can be dragged onto a particular row; everything else fills whatever rows are left, in order
    const buckets = Array.from({ length: rows }, () => []), leftover = []
    order.forEach((data, i) => {
      const slot = i - pageStart
      if (slot < 0 || slot >= this.capacity) return
      const want = data.shelf
      if (Number.isInteger(want) && want >= 0 && want < rows && buckets[want].length < this.perShelf) buckets[want].push(i)
      else leftover.push(i)
    })
    for (const row of buckets) while (leftover.length && row.length < this.perShelf) row.push(leftover.shift())
    const rowOf = new Map()
    buckets.forEach((row, r) => row.forEach(i => rowOf.set(i, r)))
    order.forEach((data, i) => {
      const book = this.books.get(data.id), slot = i - pageStart
      const onPage = slot >= 0 && slot < this.capacity
      book.group.visible = onPage || book === this.held
      book.dim(filtering && !this.matches(data))
      if (!onPage) { book.home = V(X[1], -3, -.9); if (book !== this.held) book.group.position.copy(book.home); return }
      const row = rowOf.get(i) ?? 0, { t, h, d } = book.size
      x[row] ??= -W / 2 + .02
      // top shelf first
      book.home = V(X[1] + x[row] + t / 2, base + (rows - 1 - row) * gap + h / 2, -.9 + .19 - d / 2 + (filtering && this.matches(data) ? .07 : 0))
      x[row] += t + .006
      if (book === this.held || book === this.dragging) return
      if (fresh.includes(book)) {
        const from = book.home.clone().add(V(0, .5, .7))
        book.group.position.copy(from); book.group.quaternion.copy(FACING)
        this.tween(550, k => this.move(book, from, book.home, FACING, STANDING, k), fresh.indexOf(book) * 70, book)
      } else {
        const from = book.group.position.clone(), q = book.group.quaternion.clone()
        if (from.y < -1) book.group.position.copy(book.home)
        else if (from.distanceTo(book.home) > .001) this.tween(300, k => this.move(book, from, book.home, q, STANDING, k), 0, book)
      }
    })
  }

  setShelfPage(n) { this.shelfPage = Math.max(0, n); this.arrange() }

  // which almari row a dropped book is nearest to, by height
  rowAt(y) {
    if (!this.spec) return null
    const { rows, gap, base } = this.spec
    return clamp(rows - 1 - Math.round((y - base - .2) / gap), 0, rows - 1)
  }

  // ---------- animation ----------
  tween(ms, f, delay = 0, key) {
    if (this.calm) { ms = 1; delay = 0 }
    if (key) for (const t of this.tweens) if (t.key === key) { this.tweens.delete(t); t.done() }
    return new Promise(done => this.tweens.add({ start: performance.now() + delay, ms, f, done, key }))
  }
  move(book, from, to, qa, qb, k, arc = 0) {
    book.group.position.lerpVectors(from, to, k)
    book.group.position.y += Math.sin(k * Math.PI) * arc
    book.group.quaternion.slerpQuaternions(qa, qb, k)
  }
  fly(book, to, quaternion, ms, arc = 0) {
    const from = book.group.position.clone(), q = book.group.quaternion.clone()
    return this.tween(ms, k => this.move(book, from, to, q, quaternion, k, arc), 0, book)
  }
  // where a held book sits: just in front of the camera
  holdPoint(distance = .95, down = -.01) {
    const dir = this.camera.getWorldDirection(V())
    return this.camera.position.clone().addScaledVector(dir, distance).add(V(0, down, 0))
  }
  walk(to, ms) {
    const from = this.p
    this.target = to
    this.stopSteps?.()
    if (!this.calm && Math.abs(to - from) > .02) this.stopSteps = footsteps(ms)
    return this.tween(ms, k => { this.p = lerp(from, to, k) }, 0, 'walk')
  }
  setBusy(on) { this.busy = on; this.on.busy(on) }

  async take(id) {
    const book = this.books.get(id)
    if (!book || this.busy) return
    this.setBusy(true)
    if (this.held && this.held !== book) await this.putBack(true)
    if (Math.abs(this.p - 1) > .02) await this.walk(1, 500 + Math.abs(this.p - 1) * 250)
    const index = Math.floor(this.indexOf(id) / this.capacity)
    if (index !== this.shelfPage) { this.setShelfPage(index); await this.tween(320, () => {}) }
    this.held = book; book.group.visible = true
    if (this.almariSwing < 1) { play('glassOpen'); await this.tween(600, k => { this.almariSwing = Math.max(this.almariSwing, k) }, 0, 'almari'); this.on.almari?.(true) }
    play('slide')
    await this.fly(book, book.home.clone().add(V(0, 0, .36)), STANDING, 170)
    book.detail(true)
    play('lift')
    await this.fly(book, this.holdPoint(), FACING, 380, .04)
    this.setBusy(false); this.on.held(id)
  }
  indexOf(id) {
    const byTitle = this.filter.sort === 'title'
    const list = [...this.data].sort((a, b) => byTitle ? a.title.localeCompare(b.title) : (b.opened || b.added) - (a.opened || a.added))
    return [...list.filter(b => this.matches(b)), ...list.filter(b => !this.matches(b))].findIndex(b => b.id === id)
  }

  async putBack(chained) {
    const book = this.held
    if (!book) return
    if (!chained) this.setBusy(true)
    this.on.held(null)
    play('lift')
    await this.fly(book, book.home.clone().add(V(0, 0, .36)), STANDING, 360)
    book.detail(false)
    play('slide')
    await this.fly(book, book.home, STANDING, 170)
    play('place')
    this.held = null
    if (!chained) { this.setBusy(false); this.arrange() }
  }

  // Lift the book, walk to the desk, set it down, open it. `pages` may still be drawing.
  async read(id, pages) {
    const book = this.books.get(id)
    if (this.held !== book) await this.take(id)
    this.setBusy(true); this.on.held(null)
    const loading = Promise.resolve(pages).then(([left, right]) => book.setPages(left, right))
    this.carrying = book
    await this.walk(2, 950)
    this.carrying = null
    const { t } = book.size, spot = V(X[2], P.DESK_TOP + t / 2 + .006, -.12)
    const sit = this.tween(600, k => { this.sit = k })
    play('chair'); play('lift')
    await this.fly(book, spot, FLAT, 550, .14)
    play('set')
    await Promise.all([sit, loading])
    await this.open(book, true)
    await this.tween(350, k => { this.peek = k })
  }

  async open(book, opening) {
    const x = book.group.position.x, shift = opening ? book.size.d / 2 : -book.size.d / 2
    const from = book.hinge.rotation.y, to = opening ? OPEN : 0
    if (opening) { play('cover'); play('flutter', .28); play('flutter', .4) }
    else { play('flutter'); play('flutter', .12); play('shut', this.calm ? 0 : .52) }
    await this.tween(650, k => {
      book.hinge.rotation.y = lerp(from, to, k)
      book.group.position.x = x + shift * k
      book.leaves.forEach((l, i) => {
        const lag = clamp(k * 1.5 - .2 - i * .17, 0, 1)
        l.rotation.y = opening ? lerp(0, OPEN * .99, lag) : lerp(OPEN * .99, 0, clamp(k * 1.5 - i * .17, 0, 1))
        l.visible = lag > 0 && lag < .995
      })
    })
    book.leaves.forEach(l => { l.visible = false })
  }

  // Close the book on the desk, carry it back and slide it into its place.
  async giveBack(id, pages, finished) {
    const book = this.books.get(id)
    this.setBusy(true)
    this.almariSwing = 1; this.on.almari?.(true)
    this.p = this.target = 2; this.sit = 1; this.peek = 1; this.held = book
    const { t, d } = book.size
    await book.setPages(pages.left, pages.right)
    book.group.visible = true; book.detail(true)
    book.group.position.set(X[2] + d / 2, P.DESK_TOP + t / 2 + .006, -.12); book.group.quaternion.copy(FLAT)
    book.hinge.rotation.y = OPEN
    await this.tween(300, k => { this.peek = 1 - k })
    await this.open(book, false)
    if (finished) { this.on.finished(book.data.title); await this.tween(900, () => {}) }
    const stand = this.tween(500, k => { this.sit = 1 - k })
    play('chair'); play('lift')
    await this.fly(book, this.holdPoint(), FACING, 500, .1)
    await stand
    this.carrying = book
    await this.walk(1, 900)
    this.carrying = null
    const page = Math.floor(this.indexOf(id) / this.capacity)
    if (page !== this.shelfPage) this.setShelfPage(page)
    await this.putBack(true)
    this.setBusy(false); this.arrange()
  }

  // Drop into the basket, then tell the app.
  async discard(id) {
    const book = this.books.get(id)
    if (!book) return
    this.setBusy(true); this.on.held(null)
    this.held = book; book.detail(true)
    const b = this.basket.position
    play('lift')
    await this.fly(book, V(b.x, .72, b.z), FACING, 380, .15)
    await this.fly(book, V(b.x, .1, b.z), FLAT, 240)
    play('basket')
    await this.tween(220, k => { const s = Math.sin(k * Math.PI) * .09; this.basket.scale.set(1 + s, 1 - s, 1 + s) })
    this.held = null; this.setBusy(false)
    this.on.discard(id)
  }

  // ---------- input ----------
  go(n) {
    if (this.look) { this.leave().then(() => !this.look && this.go(n)); return }
    n = clamp(Math.round(n), 0, LAST)
    if (this.busy || this.held || this.dragging || n === this.target) return
    this.walk(n, 700 + Math.abs(n - this.p) * 350)
  }

  pick(e) {
    const r = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), this.camera)
    if (Math.abs(this.p - 1) > .12) return null
    // the closed doors are glass, so they never block a book
    const hit = this.ray.intersectObjects([...this.books.values()].filter(b => b.group.visible).map(b => b.group), true).find(h => h.object.userData.book)
    return hit?.object.userData.book || null
  }

  overBasket(e) {
    const r = this.canvas.getBoundingClientRect(), c = this.basket.position.clone().add(V(0, .2, 0)).project(this.camera)
    const x = (c.x + 1) / 2 * r.width, y = (1 - c.y) / 2 * r.height
    return Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) < Math.max(70, r.height * .11)
  }

  listen() {
    const c = this.canvas, offs = []
    const on = (target, name, f, opts) => { target.addEventListener(name, f, opts); offs.push(() => target.removeEventListener(name, f, opts)) }
    let down = null, lastWheel = 0, stepped = 0
    on(window, 'wheel', e => {
      if (this.paused || e.ctrlKey || e.target.closest?.('[data-scroll]')) return
      e.preventDefault()
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      const now = performance.now(), fresh = now - lastWheel > 180
      lastWheel = now
      if (Math.abs(d) < 4 || now - stepped < 700 || (!fresh && now - stepped < 1300)) return
      stepped = now
      this.go(this.target + Math.sign(d))
    }, { passive: false })
    on(c, 'pointerdown', e => {
      if (e.button) return
      if (this.look) { down = { x: e.clientX, y: e.clientY, wipe: this.look.type === 'photo' }; c.setPointerCapture(e.pointerId); if (down.wipe) this.wipe(e); return }
      down = { x: e.clientX, y: e.clientY, book: this.busy ? null : this.pick(e), moved: false, q: this.held?.group.quaternion.clone() }
      c.setPointerCapture(e.pointerId)
    })
    on(c, 'pointermove', e => {
      if (this.look) { if (down?.wipe) this.wipe(e); return }
      if (!down) { const book = !this.busy && !this.held && this.pick(e); this.hover(book || null); if (!book && !this.busy && this.thing(e)) c.style.cursor = 'pointer'; else if (!book) c.style.cursor = 'grab'; return }
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      if (!down.moved && Math.hypot(dx, dy) < 8) return
      down.moved = true
      this.wake()
      if (this.busy) return
      if (this.held) { // turn the book in your hands
        this.held.group.quaternion.setFromAxisAngle(V(0, 1, 0), dx / 130).multiply(down.q)
      } else if (down.book) {
        if (!this.dragging) play('slide')
        const book = this.dragging ||= down.book
        this.hover(null); this.on.dragging(true); book.detail(true)
        const plane = new THREE.Plane(V(0, 0, 1), -(this.basket.position.z + .05)), at = V()
        const r = c.getBoundingClientRect()
        this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), this.camera)
        if (this.ray.ray.intersectPlane(plane, at)) { at.y = Math.max(at.y, .3); book.group.position.copy(at); book.group.quaternion.slerp(FACING, .2) }
        this.basket.userData.glow.emissive.set(this.overBasket(e) ? '#c0392b' : '#000000')
      }
    })
    const up = e => {
      if (!down) return
      const d = down; down = null
      if (this.look) { if (d.wipe) this.wiped(); return }
      if (this.dragging) {
        const book = this.dragging; this.dragging = null
        this.on.dragging(false); this.basket.userData.glow.emissive.set('#000000')
        if (this.overBasket(e)) this.discard(book.id)
        else {
          const row = this.rowAt(book.group.position.y)
          if (row != null && row !== book.data.shelf) { book.data.shelf = row; this.on.reshelf?.(book.id, row) }
          book.detail(false); this.arrange(); play('place', .25)
        }
      } else if (!d.moved && d.book && !this.held) this.take(d.book.id)
      else if (!d.moved && !this.held && !this.busy) this.tap(e)
      else if (d.moved && !this.held && !d.book && Math.abs(e.clientX - d.x) > 45) this.go(this.target - Math.sign(e.clientX - d.x))
    }
    on(c, 'pointerup', up); on(c, 'pointercancel', up)
    on(window, 'keydown', e => {
      if (this.paused || e.target.closest?.('input, select, textarea')) return
      if (this.look) { if (e.key === 'Escape') this.leave(); return }
      if (e.key === 'Escape') { if (this.held && !this.busy) this.putBack() }
      else if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); this.go(this.target + 1) }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); this.go(this.target - 1) }
      else if (e.key === 'Home') this.go(0)
      else if (e.key === 'End') this.go(LAST)
      else if (e.key === 'Delete' && this.held && !this.busy) this.discard(this.held.id)
    })
    on(window, 'resize', () => this.resize())
    this.off = () => offs.forEach(f => f())
  }

  hover(book) {
    if (book === this.hovered) return
    const old = this.hovered; this.hovered = book
    this.canvas.style.cursor = book ? 'pointer' : 'grab'
    if (book) play('hover')
    this.on.hover(book ? book.title : '')
    for (const [b, out] of [[old, 0], [book, .07]]) {
      if (!b || b === this.held || b === this.dragging || !b.home) continue
      const from = b.group.position.clone()
      const to = b.home.clone().add(V(0, 0, out))
      this.tween(140, k => { if (b !== this.held && b !== this.dragging) b.group.position.lerpVectors(from, to, k) }, 0, b)
    }
  }

  // ---------- frame ----------
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight
    this.renderer.setSize(w, h, false)
    this.view = { w, h, a: w / h }
    this.camera.aspect = w / h
    const tall = w / h < .85
    const changed = this.tall !== tall
    if (changed && this.look) this.leave()
    this.buildAlmari(tall)
    if (changed && this.data) this.arrange()
    if (changed && this.held && !this.busy) this.putBack()
    this.wake()
  }

  // camera pose at each station, fitted to the screen shape
  pose(i) {
    const a = this.camera.aspect, tan = Math.tan(THREE.MathUtils.degToRad(20))
    const fit = (w, h) => Math.max(w / (2 * tan * a), h / (2 * tan))
    if (i === 0) { const d = fit(this.tall ? 2 : 3.6, 2.7); return [V(X[0] + .25, 1.55, d - .5), V(X[0] + .25, 1.15, -.5)] }
    if (i === 1) {
      const { W, H } = this.spec, d = fit(this.tall ? W + .25 : W + 1.05, H + (this.tall ? .9 : .5))
      return [V(X[1] + (this.tall ? 0 : .12), H / 2 + .42, d - .7), V(X[1] + (this.tall ? 0 : .12), H / 2 + .06, -.8)]
    }
    const d = fit(this.tall ? 1.8 : 2.9, 1.9)
    return [V(X[2], 1.3 + d * .3, d - .35), V(X[2], .98, -.35)]
  }

  // draw for a moment after anything changes; stay idle otherwise
  wake() { this.until = performance.now() + 500; this.shadows = true }

  door() {
    const [pos] = this.pose(0), a = this.camera.aspect
    this.startAt = pos.clone().add(V(0, 0, 2.6))
    const h = 1.75, w = Math.max(1.1, h * .9 * a)
    this.front = P.entrance(this.M, w, h)
    this.front.position.set(pos.x, pos.y - .1, this.startAt.z - 1.7)
    this.scene.add(this.front)
  }

  // open the doors and step inside
  async start() {
    play('door')
    await this.tween(2100, k => { this.intro = k })
    this.scene.remove(this.front); this.front = null; this.wake()
  }

  frame(now) {
    const dt = now - (this.last || now); this.last = now
    let moving = this.tweens.size > 0 || !!this.carrying || !!this.dragging
    if (this.tweens.size) this.shadows = true
    for (const tw of this.tweens) {
      const k = clamp((now - tw.start) / tw.ms, 0, 1)
      if (now < tw.start) continue
      tw.f(ease(k))
      if (k >= 1) { this.tweens.delete(tw); tw.done() }
    }
    // idle: redraw twice a second, for the clocks and late textures
    if (!moving && now > this.until && now - (this.drawn || 0) < 500) return
    this.drawn = now

    // a slow machine drops resolution only while things move; still views stay sharp
    if (moving && dt > 0 && dt < 250) {
      this.slow = dt > 30 ? this.slow + 1 : Math.max(0, this.slow - 1)
      if (this.slow > 25) this.lowPower = true
    }
    const ratio = moving && this.lowPower ? Math.min(1, this.full) : this.full
    if (ratio !== this.ratio) { this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(this.view.w, this.view.h, false) }

    const p = this.p, i = Math.min(1, Math.floor(p)), k = p - i
    const [a, la] = this.pose(i), [b, lb] = this.pose(i + 1)
    const pos = a.lerp(b, k), look = la.lerp(lb, k)
    pos.z += Math.sin(k * Math.PI) * .6
    const sit = this.sit || 0, peek = this.peek || 0
    if (sit) {
      const near = Math.max(1, .95 / this.camera.aspect)
      pos.lerp(V(X[2], P.DESK_TOP + 1.0 * near, -.12 + .78 * near), sit); look.lerp(V(X[2], P.DESK_TOP, -.14), sit)
      pos.lerp(V(X[2], P.DESK_TOP + .66 * near, -.12 + .12 * near), peek); look.lerp(V(X[2], P.DESK_TOP, -.13), peek)
    }
    const intro = this.intro
    if (this.front) {
      pos.lerpVectors(this.startAt, pos.clone(), smooth(intro, .12, 1))
      look.y = lerp(pos.y - .1, look.y, intro)
      for (const leaf of this.front.userData.leaves) leaf.rotation.y = -leaf.userData.side * smooth(intro, 0, .65) * 1.9
    }
    if (this.zk && this.lookPos) { pos.lerp(this.lookPos, this.zk); look.lerp(this.lookTarget, this.zk) }
    this.camera.position.copy(pos); this.camera.lookAt(look)

    // on the entrance, leave room for the headline
    const { w, h } = this.view, hero = clamp(1 - p, 0, 1) * (1 - sit) * intro * (1 - this.zk)
    this.camera.setViewOffset(w, h, this.tall ? 0 : -w * .2 * hero, this.tall ? h * .2 * hero : 0, w, h)

    const openness = smooth(p, .45, .95) * (1 - smooth(p, 1.2, 1.7)) * this.almariSwing
    if (openness > .3 !== !!this.glassOpen) { this.glassOpen = openness > .3; play(this.glassOpen ? 'glassOpen' : 'glassClose') }
    for (const door of this.doors) door.rotation.y = door.userData.side * openness * 1.95
    if (this.carrying) {
      const c = this.carrying.group
      c.position.copy(this.holdPoint()); c.quaternion.copy(FACING)
    }
    const date = roomNow(), m = date.getMinutes() / 60
    for (const c of [this.almariClock, this.deskClock]) {
      const [hh, mm, ss] = c.userData.hands
      ss.rotation.z = -date.getSeconds() / 60 * Math.PI * 2
      hh.rotation.z = -((date.getHours() % 12) + m) / 12 * Math.PI * 2; mm.rotation.z = -m * Math.PI * 2
    }
    // the window shows the real hour; repainting the sky only when the minute actually changes
    const minute = date.getHours() * 60 + date.getMinutes()
    if (this.sky && minute !== this.skyMinute) { this.skyMinute = minute; this.sky.draw(minute / 60); this.daylight(minute / 60); if (this.look?.type === 'clock') this.report() }
    // the curtain stirs like it's catching a breeze through the window
    if (this.curtain) {
      const t = now / 1000
      for (const fold of this.curtain) {
        const k = fold.userData.k, phase = k * .7
        const gust = Math.sin(t * .55 + phase) * .55 + Math.sin(t * 1.35 + phase * 1.8) * .3 + Math.sin(t * .22 + phase * .4) * .22
        fold.rotation.z = gust * (.04 + this.shutter * .09)
        fold.position.x = fold.userData.baseX + gust * .018
        fold.position.z = fold.userData.baseZ + Math.abs(gust) * .01
      }
    }
    const near = Math.round(p)
    if (near !== this.near) { this.near = near; this.on.station(near) }
    const state = p + ':' + this.busy
    if (state !== this.sent) { this.sent = state; this.on.frame(p, this.busy) }
    this.renderer.shadowMap.needsUpdate = !!this.shadows; this.shadows = false
    this.renderer.render(this.scene, this.camera)
  }

  run(on) {
    this.paused = !on
    cancelAnimationFrame(this.raf)
    if (!on) return
    this.last = 0; this.wake()
    const tick = now => { this.frame(now); this.raf = requestAnimationFrame(tick) }
    this.raf = requestAnimationFrame(tick)
  }

  dispose() { this.run(false); this.off(); this.renderer.dispose() }
}
Object.assign(World.prototype, interact)
