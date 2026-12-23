// The furniture and objects in the room, all built from 3D shapes.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { wood, rugTexture, artTexture, clockTexture, skyTexture, glowTexture, doorTexture, plateTexture, imageTexture, rnd } from './materials'

const cache = new Map() // same look, same material, so parts can be drawn together
export function mat(color, roughness = .7, metalness = 0, extra) {
  const key = !extra && `${color}|${roughness}|${metalness}`
  if (key && cache.has(key)) return cache.get(key)
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  if (key) cache.set(key, m)
  return m
}
export const matte = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra })

// Join every part that shares a material into one mesh: hundreds of draws become a few dozen.
export function merge(root) {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert(), buckets = new Map(), used = []
  const visit = o => {
    if (o !== root && o.userData.live) return
    if (o.isMesh) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      g.applyMatrix4(inverse.clone().multiply(o.matrixWorld))
      const key = o.material.uuid + o.castShadow
      if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, list: [] })
      buckets.get(key).list.push(g); used.push(o)
    }
    o.children.forEach(visit)
  }
  visit(root)
  used.forEach(o => { o.removeFromParent(); o.geometry.dispose() })
  for (const { material, cast, list } of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(list), material)
    m.castShadow = cast; m.receiveShadow = true; root.add(m)
    list.forEach(g => g.dispose())
  }
}

// a soft pool of lamp light, far cheaper than a real light
const glows = new Map()
export function glow(w, h, color = '#ffb861', opacity = .5) {
  const key = color + opacity
  if (!glows.has(key)) glows.set(key, new THREE.MeshBasicMaterial({ map: glowTexture(), color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glows.get(key))
  return m
}

// The front door of the reading room. It fills the screen, then swings open.
export function entrance(M, width, height) {
  const root = new THREE.Group(), leafW = width / 2
  const wooden = mat('#ffffff', .5, 0, { map: doorTexture() })
  root.userData.leaves = [-1, 1].map(s => {
    const pivot = new THREE.Group(); pivot.position.x = s * leafW; root.add(pivot)
    const cx = -s * leafW / 2
    box(leafW - .006, height, .06, wooden, cx, 0, 0, pivot, .006)
    for (const [y, h] of [[height * .23, height * .34], [-height * .22, height * .36]]) {
      const w = leafW * .7
      for (const yy of [y - h / 2, y + h / 2]) box(w, .022, .03, M.walnutDark, cx, yy, .035, pivot)
      for (const xx of [cx - w / 2, cx + w / 2]) box(.022, h, .03, M.walnutDark, xx, y, .035, pivot)
    }
    const handle = -s * (leafW - .07)
    cyl(.014, .014, .2, M.brass, handle, -.02, .09, pivot, 12)
    for (const y of [.07, -.11]) cyl(.008, .008, .06, M.brass, handle, y, .06, pivot, 8).rotation.x = Math.PI / 2
    const half = new THREE.PlaneGeometry(Math.min(.3, leafW * .75), .15), uv = half.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * .5 + (s < 0 ? 0 : .5))
    mesh(half, mat('#ffffff', .35, .5, { map: plateTexture() }), -s * (leafW - half.parameters.width / 2), .2, .11, pivot)
    pivot.userData.side = s
    pivot.traverse(o => { o.castShadow = false })
    merge(pivot)
    return pivot
  })
  return root
}

export function mesh(geometry, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true
  parent?.add(m)
  return m
}
export const box = (w, h, d, material, x, y, z, parent, r = .012) => mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), material, x, y, z, parent)
export const cyl = (top, bottom, h, material, x, y, z, parent, seg = 32) => mesh(new THREE.CylinderGeometry(top, bottom, h, seg), material, x, y, z, parent)
export const ball = (r, material, x, y, z, parent) => mesh(new THREE.SphereGeometry(r, 24, 18), material, x, y, z, parent)
const lathe = (points, material, x, y, z, parent) => mesh(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 32), material, x, y, z, parent)
const group = (x = 0, y = 0, z = 0, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g }

export function materials() {
  return {
    walnut: mat('#ffffff', .55, 0, { map: wood('#5b3620') }),
    walnutDark: mat('#ffffff', .65, 0, { map: wood('#3a2213') }),
    oak: mat('#ffffff', .5, 0, { map: wood('#9a6a3f') }),
    brass: mat('#c89b4e', .28, .95),
    iron: mat('#25221f', .45, .7),
    ceramic: mat('#f1ece2', .25),
    terracotta: mat('#b4623f', .8),
    leaf: mat('#4f7a3a', .65, 0, { side: THREE.DoubleSide }),
    leafDark: mat('#35602f', .65, 0, { side: THREE.DoubleSide }),
    wicker: mat('#b98a52', .9),
    fabric: mat('#a2543c', .95),
    fabricDark: mat('#7f3e2c', .95),
    paper: mat('#efe6d0', .9),
    cream: mat('#e9dcc0', .8),
    ink: mat('#1d2430', .4),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe4ea', roughness: .04, metalness: .3, transparent: true, opacity: .13, depthWrite: false }),
  }
}

export function plant(M, scale = 1) {
  const g = group()
  lathe([[0, 0], [.07, 0], [.1, .15], [.108, .16], [.09, .16], [.085, .14], [0, .14]], M.terracotta, 0, 0, 0, g)
  const leaf = new THREE.SphereGeometry(.05, 10, 8)
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, up = rnd(), r = .03 + rnd() * .09 * (1 - up * .5)
    const m = mesh(leaf, i % 3 ? M.leaf : M.leafDark, Math.cos(a) * r, .17 + up * .2, Math.sin(a) * r, g)
    m.scale.set(.55, .16, 1.15); m.rotation.set(rnd() - .8, -a + Math.PI / 2, rnd() - .5)
  }
  g.scale.setScalar(scale)
  return g
}

export function mug(M, color = '#e7dfd0') {
  const g = group(), m = mat(color, .3)
  lathe([[0, 0], [.04, 0], [.048, .01], [.05, .105], [.043, .105], [.04, .02], [0, .02]], m, 0, 0, 0, g)
  mesh(new THREE.TorusGeometry(.028, .008, 10, 24, Math.PI), m, .05, .056, 0, g).rotation.z = -Math.PI / 2
  cyl(.042, .042, .002, mat('#4a2410', .15), 0, .09, 0, g)
  return g
}

export function glasses(M) {
  const g = group()
  for (const x of [-.055, .055]) {
    mesh(new THREE.TorusGeometry(.043, .004, 8, 32), M.iron, x, .045, 0, g)
    mesh(new THREE.CircleGeometry(.041, 32), M.glass, x, .045, 0, g)
    cyl(.003, .003, .14, M.iron, x * 1.85, .05, -.07, g, 8).rotation.x = Math.PI / 2
  }
  cyl(.003, .003, .028, M.iron, 0, .06, 0, g, 8).rotation.z = Math.PI / 2
  return g
}

export function pencilCup(M) {
  const g = group()
  mesh(new THREE.CylinderGeometry(.045, .04, .11, 24, 1, true), mat('#c89b4e', .3, .9, { side: THREE.DoubleSide }), 0, .055, 0, g)
  cyl(.04, .04, .004, M.brass, 0, .004, 0, g)
  for (let i = 0; i < 6; i++) {
    const p = group(Math.cos(i) * .018, .02, Math.sin(i) * .018, g)
    cyl(.006, .006, .17, mat(['#e2a23a', '#a4503f', '#3f6d63'][i % 3], .5), 0, .085, 0, p, 6)
    cyl(0, .006, .022, M.cream, 0, .181, 0, p, 6)
    p.rotation.set(Math.sin(i) * .2, 0, -Math.cos(i) * .2)
  }
  return g
}

export function globe(M) {
  const g = group()
  cyl(.07, .085, .025, M.walnutDark, 0, .012, 0, g)
  cyl(.008, .008, .07, M.brass, 0, .055, 0, g, 12)
  const world = group(0, .19, 0, g); world.rotation.z = .4
  ball(.1, mat('#2f6272', .35), 0, 0, 0, world)
  const land = mat('#c7a563', .6)
  for (let i = 0; i < 14; i++) {
    const v = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize()
    const m = ball(.028 + rnd() * .018, land, v.x * .088, v.y * .088, v.z * .088, world)
    m.lookAt(v.multiplyScalar(5).add(new THREE.Vector3(0, .19, 0))); m.scale.z = .42
  }
  mesh(new THREE.TorusGeometry(.116, .005, 8, 40, Math.PI * 1.25), M.brass, 0, 0, 0, world).rotation.z = -Math.PI * .62
  return g
}

export function clock(M) {
  const g = group()
  for (const x of [-.055, .055]) cyl(.008, .012, .035, M.brass, x, .018, 0, g, 12)
  cyl(.1, .1, .06, M.brass, 0, .128, 0, g).rotation.x = Math.PI / 2
  mesh(new THREE.CircleGeometry(.086, 40), mat('#ffffff', .6, 0, { map: clockTexture() }), 0, .128, .0305, g)
  const hand = (len, w) => { const p = group(0, .128, .034, g); box(w, len, .003, M.ink, 0, len / 2 - .008, 0, p); return p }
  const second = hand(.074, .0022); second.children[0].material = mat('#b3261e')
  g.userData.hands = [hand(.048, .008), hand(.068, .005), second]
  g.userData.live = true
  return g
}

export function vase(M, color = '#e8e2d6') {
  const g = group()
  lathe([[0, 0], [.05, 0], [.085, .07], [.075, .15], [.032, .2], [.04, .24], [.03, .24], [.024, .2], [0, .2]], mat(color, .22), 0, 0, 0, g)
  return g
}

export function stack(M, count = 3, colors = ['#7a2e3d', '#d8c9a3', '#2f4060']) {
  const g = group()
  let y = 0
  for (let i = 0; i < count; i++) {
    const h = .04 + rnd() * .018, w = .26 - i * .018, b = group(rnd() * .02, y + h / 2, 0, g)
    box(w, .008, .19, mat(colors[i % colors.length], .7), 0, h / 2 - .004, 0, b, .003)
    box(w, .008, .19, mat(colors[i % colors.length], .7), 0, -h / 2 + .004, 0, b, .003)
    box(.012, h, .19, mat(colors[i % colors.length], .7), -w / 2 + .006, 0, 0, b, .003)
    box(w - .022, h - .014, .178, M.paper, .002, 0, 0, b, .002)
    b.rotation.y = (rnd() - .5) * .3
    y += h
  }
  return g
}

export function basket(M) {
  const g = group()
  const side = lathe([[0, 0], [.2, 0], [.245, .3], [.225, .3], [.185, .025], [0, .025]], M.wicker, 0, 0, 0, g)
  side.material = M.wicker.clone(); side.material.side = THREE.DoubleSide
  for (let i = 0; i < 8; i++) mesh(new THREE.TorusGeometry(.203 + i * .0058, .009, 8, 48), side.material, 0, .025 + i * .038, 0, g).rotation.x = Math.PI / 2
  const rim = mesh(new THREE.TorusGeometry(.238, .019, 10, 48), side.material, 0, .305, 0, g)
  rim.rotation.x = Math.PI / 2
  g.userData.glow = side.material
  return g
}

export function frame(M, w, h, texture) {
  const g = group()
  g.userData.size = { w, h }
  box(w + .08, h + .08, .035, M.walnutDark, 0, 0, 0, g)
  box(w + .02, h + .02, .006, M.cream, 0, 0, .019, g)
  mesh(new THREE.PlaneGeometry(w - .08, h - .08), mat('#ffffff', .9, 0, { map: texture }), 0, 0, .0235, g)
  return g
}
export const fern = (M, w = .42, h = .54) => frame(M, w, h, artTexture('#efe7d2', '#5d7049', 'fern'))
export const sunPrint = (M, w = .36, h = .46) => frame(M, w, h, artTexture('#e9dcc0', '#b4623f', 'sun'))

// Real portraits, hung on the wall in front of the reading desk — your own chosen images,
// shipped with the project at public/portraits so they always load.
export const ambedkarPortrait = (M, w = .42, h = .56) => frame(M, w, h, imageTexture('/portraits/ambedkar.jpg'))
export const shivajiPortrait = (M, w = .42, h = .56) => frame(M, w, h, imageTexture('/portraits/shivaji.jpg'))
export const phulePortrait = (M, w = .42, h = .56) => frame(M, w, h, imageTexture('/portraits/phule.jpg'))

export function rug(w, d, colors) {
  const m = mesh(new THREE.BoxGeometry(w, .012, d), mat('#ffffff', 1, 0, { map: rugTexture(...colors) }), 0, .006, 0)
  m.castShadow = false
  return m
}

export function windowUnit(M) {
  const g = group(), W = 1.15, H = 1.45
  // kept out of the room-wide merge so the sky can be repainted and the curtain can sway
  g.userData.live = true
  const sky = skyTexture()
  mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: sky.texture, toneMapped: false }), 0, 0, .012, g)
  g.userData.sky = sky
  for (const x of [-W / 2, W / 2]) box(.08, H + .08, .07, M.cream, x, 0, .035, g)
  for (const y of [-H / 2, H / 2]) box(W + .08, .08, .07, M.cream, 0, y, .035, g)
  // two shutters hinged at the sides, swinging into the room
  g.userData.leaves = [-1, 1].map(s => {
    const leaf = group(s * W / 2, 0, .06, g), w = W / 2, cx = -s * w / 2
    for (const x of [cx - w / 2 + .022, cx + w / 2 - .022]) box(.044, H - .06, .03, M.cream, x, 0, 0, leaf)
    for (const y of [-H / 2 + .05, .12, H / 2 - .05]) box(w, .04, .03, M.cream, cx, y, 0, leaf)
    mesh(new THREE.PlaneGeometry(w - .06, H - .1), M.glass, cx, 0, 0, leaf)
    box(.018, .1, .03, M.brass, -s * (w - .035), 0, .025, leaf)
    leaf.userData.side = s
    return leaf
  })
  box(W + .22, .05, .16, M.cream, 0, -H / 2 - .06, .08, g)
  const rod = cyl(.014, .014, W + .75, M.brass, 0, H / 2 + .13, .12, g, 12)
  rod.rotation.z = Math.PI / 2
  const curtain = g.userData.curtain = []
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = s * (W / 2 + .05 + i * .062)
    const fold = cyl(.045, .062, H + .5, i % 2 ? M.fabric : M.fabricDark, x, -.13, .11, g, 12)
    fold.userData.baseX = x; fold.userData.baseZ = .11; fold.userData.k = curtain.length
    curtain.push(fold)
  }
  return g
}

export function armchair(M) {
  const g = group()
  for (const x of [-.34, .34]) for (const z of [-.27, .27]) cyl(.028, .018, .16, M.walnutDark, x, .08, z, g, 12)
  box(.82, .2, .7, M.fabricDark, 0, .26, 0, g, .07)
  box(.62, .15, .58, M.fabric, 0, .42, .05, g, .07)
  const back = box(.78, .72, .18, M.fabric, 0, .72, -.3, g, .09); back.rotation.x = -.13
  for (const x of [-.39, .39]) { box(.16, .34, .68, M.fabricDark, x, .47, 0, g, .07); cyl(.085, .085, .68, M.fabric, x, .65, 0, g).rotation.x = Math.PI / 2 }
  const pillow = box(.34, .3, .11, mat('#d9a441', .95), -.1, .63, -.12, g, .055); pillow.rotation.set(-.16, .12, .14)
  return g
}

export function floorLamp(M) {
  const g = group()
  cyl(.17, .19, .03, M.iron, 0, .015, 0, g)
  cyl(.013, .013, 1.5, M.brass, 0, .77, 0, g, 12)
  mesh(new THREE.CylinderGeometry(.15, .25, .28, 32, 1, true), mat('#f4ddb0', .9, 0, { side: THREE.DoubleSide, emissive: '#d99b4a', emissiveIntensity: .55 }), 0, 1.6, 0, g)
  ball(.045, new THREE.MeshBasicMaterial({ color: '#ffe9bd' }), 0, 1.56, 0, g).castShadow = false
  return g
}

export function sideTable(M) {
  const g = group()
  cyl(.27, .27, .035, M.oak, 0, .55, 0, g, 48)
  cyl(.022, .03, .52, M.walnutDark, 0, .28, 0, g)
  cyl(.17, .2, .03, M.walnutDark, 0, .015, 0, g)
  return g
}

export function bankerLamp(M) {
  const g = group()
  cyl(.09, .11, .028, M.brass, 0, .014, 0, g)
  cyl(.011, .011, .34, M.brass, 0, .19, 0, g, 12)
  cyl(.008, .008, .14, M.brass, 0, .36, .06, g, 12).rotation.x = Math.PI / 2
  const shade = mesh(new THREE.CylinderGeometry(.085, .085, .34, 32, 1, true, 0, Math.PI), mat('#1f6b4c', .18, .15, { side: THREE.DoubleSide }), 0, .36, .13, g)
  shade.rotation.z = Math.PI / 2
  const bulb = cyl(.018, .018, .26, new THREE.MeshBasicMaterial({ color: '#ffe3a8' }), 0, .37, .13, g, 12)
  bulb.rotation.z = Math.PI / 2; bulb.castShadow = false
  return g
}

// Top surface is at y = DESK_TOP.
export const DESK_TOP = .78
export function desk(M) {
  const g = group()
  box(2.1, .06, .95, M.oak, 0, DESK_TOP - .03, 0, g, .016)
  box(.78, .006, .56, mat('#24433a', .75), 0, DESK_TOP + .001, .1, g, .002)
  for (const x of [-.97, .97]) for (const z of [-.4, .4]) cyl(.035, .024, .72, M.walnut, x, .36, z, g, 16)
  box(1.9, .12, .03, M.walnut, 0, .66, -.4, g)
  box(.55, .16, .78, M.walnut, .66, .64, 0, g)
  for (const y of [.675, .6]) ball(.018, M.brass, .66, y, .4, g)
  return g
}

export function chair(M) {
  const g = group()
  for (const x of [-.22, .22]) for (const z of [-.2, .2]) cyl(.022, .016, .46, M.walnutDark, x, .23, z, g, 12)
  box(.52, .07, .48, M.walnut, 0, .48, 0, g, .03)
  box(.44, .045, .4, M.fabric, 0, .525, 0, g, .022)
  for (const x of [-.22, .22]) cyl(.022, .022, .55, M.walnutDark, x, .78, .21, g, 12)
  box(.52, .13, .045, M.walnut, 0, 1.02, .21, g, .02)
  for (const x of [-.09, 0, .09]) cyl(.012, .012, .45, M.walnut, x, .74, .21, g, 8)
  return g
}
