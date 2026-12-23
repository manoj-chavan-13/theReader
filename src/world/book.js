// One of the reader's books as a 3D object: two boards, a spine and a block of pages.
// Standing on the shelf the spine faces +z and the front cover faces +x.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { spineTexture, backTexture, edgeTexture, imageTexture } from './materials'
import { colorOf } from '../colors'

const BOARD = .007
let edges

export function sizeOf(b) {
  const h = .4 + [...b.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 5 * .012
  return { h, t: Math.min(.15, .115 + b.pages / 8000), d: Math.min(.34, Math.max(.22, h * (b.ratio || .7))) }
}

export class Book {
  constructor(data) {
    edges ||= edgeTexture()
    this.id = data.id
    const { h, t, d } = this.size = sizeOf(data)
    const color = colorOf(data.id)
    this.group = new THREE.Group()
    const std = (o) => new THREE.MeshStandardMaterial(o)
    const cloth = std({ color, roughness: .72 })
    this.spine = std({ roughness: .6, emissive: '#ffffff', emissiveIntensity: .28 }); this.back = std({ roughness: .72 })
    this.rightPage = std({ color: '#f6f0e0', roughness: .95 }); this.leftPage = std({ color: '#f6f0e0', roughness: .95 })
    const paper = std({ map: edges, roughness: .95 })
    const coverFace = std({ map: imageTexture(data.cover), roughness: .55 })
    const add = (geometry, material, x, y, z, parent) => {
      const m = new THREE.Mesh(geometry, material)
      m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.book = this; parent.add(m)
      return m
    }
    const slab = (w, hh, dd, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, hh, dd), material, x, y, z, parent)
    const face = (w, hh, material, x, y, z, ry, parent) => { const m = add(new THREE.PlaneGeometry(w, hh), material, x, y, z, parent); m.rotation.y = ry; m.castShadow = false; return m }

    // on the shelf: boards, inset pages and a lettered spine, joined into one mesh
    const part = (g, x, y, z) => g.translate(x, y, z)
    const covers = mergeGeometries([
      part(new THREE.BoxGeometry(BOARD, h, d), t / 2 - BOARD / 2, 0, 0),
      part(new THREE.BoxGeometry(BOARD, h, d), -t / 2 + BOARD / 2, 0, 0),
      part(new THREE.BoxGeometry(t - 2 * BOARD, h, BOARD), 0, 0, d / 2 - BOARD / 2),
    ])
    const block = part(new THREE.BoxGeometry(t - 2 * BOARD, h - .018, d - BOARD - .012), 0, 0, -BOARD / 2 + .006)
    const label = part(new THREE.PlaneGeometry(t - .004, h - .004), 0, 0, d / 2 + .0008)
    this.closed = add(mergeGeometries([covers, block, label], true), [cloth, paper, this.spine], 0, 0, 0, this.group)
    covers.dispose(); block.dispose(); label.dispose()

    // in your hands or on the desk: boards, pages and a swinging cover
    const full = this.full = new THREE.Group(); full.visible = false; this.group.add(full)
    slab(t, h, BOARD, cloth, 0, 0, d / 2 - BOARD / 2, full)
    face(t, h, this.spine, 0, 0, d / 2 + .0006, 0, full)
    slab(BOARD, h, d - BOARD, cloth, -t / 2 + BOARD / 2, 0, -BOARD / 2, full)
    face(d - BOARD, h, this.back, -t / 2 - .0006, 0, -BOARD / 2, -Math.PI / 2, full)
    slab(t - 2 * BOARD, h - .014, d - .016, paper, 0, 0, -.004, full)
    face(d - .016, h - .014, this.rightPage, t / 2 - BOARD + .0006, 0, -.004, Math.PI / 2, full)
    this.hinge = new THREE.Group()
    this.hinge.position.set(t / 2 - BOARD / 2, 0, d / 2 - BOARD); full.add(this.hinge)
    slab(BOARD, h, d - BOARD, cloth, 0, 0, -(d - BOARD) / 2, this.hinge)
    face(d - BOARD, h, coverFace, BOARD / 2 + .0006, 0, -(d - BOARD) / 2, Math.PI / 2, this.hinge)
    face(d - BOARD - .006, h - .012, this.leftPage, -BOARD / 2 - .0006, 0, -(d - BOARD) / 2, -Math.PI / 2, this.hinge)
    const loose = std({ color: '#f8f2e2', roughness: .95, side: THREE.DoubleSide })
    this.leaves = [0, 1].map(() => {
      const pivot = new THREE.Group(); pivot.position.set(t / 2 - BOARD + .0015, 0, d / 2 - BOARD - .002)
      face(d - .02, h - .02, loose, 0, 0, -(d - .02) / 2, Math.PI / 2, pivot)
      pivot.visible = false; full.add(pivot)
      return pivot
    })
    this.paint(data)
  }
  detail(on) { this.full.visible = on; this.closed.visible = !on }
  paint({ title, fav }) {
    if (title === this.title && !!fav === this.fav) return
    this.title = title; this.fav = !!fav
    const color = colorOf(this.id)
    this.spine.map?.dispose(); this.back.map?.dispose()
    this.spine.map = this.spine.emissiveMap = spineTexture(title, color, fav); this.back.map = backTexture(title, color)
    this.spine.needsUpdate = this.back.needsUpdate = true
  }
  async setPages(left, right) {
    for (const [material, src] of [[this.leftPage, left], [this.rightPage, right]]) {
      material.map?.dispose()
      material.map = src ? await imageTexture(src).ready : null
      material.color.set(src ? '#ffffff' : '#f6f0e0'); material.needsUpdate = true
    }
  }
  dim(on) { this.group.traverse(o => o.isMesh && [o.material].flat().forEach(m => { m.userData.base ||= m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(on ? .28 : 1) })) }
  dispose() {
    this.group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); [o.material].flat().forEach(m => { if (m.map !== edges) m.map?.dispose(); m.dispose() }) })
  }
}
