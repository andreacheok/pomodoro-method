import * as THREE from 'three'

/**
 * The bottom half of the tomato, where the dial numbers are printed. Shared by
 * the live dial and by the photo, so the two line up exactly.
 */
export const BASE_Y = -0.74

type Surface = (u: number, v: number, out: THREE.Vector3) => void

/** Builds a smooth mesh from a function of u and v (both 0 to 1). */
export function surfaceGeometry(fn: Surface, uSegments: number, vSegments: number) {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const p = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const du = new THREE.Vector3()
  const dv = new THREE.Vector3()
  const e = 1e-3

  for (let j = 0; j <= vSegments; j++) {
    for (let i = 0; i <= uSegments; i++) {
      const u = i / uSegments
      const v = j / vSegments
      fn(u, v, p)
      positions.push(p.x, p.y, p.z)
      uvs.push(u, v)

      const vn = Math.min(Math.max(v, e), 1 - e)
      fn(u + e, vn, a)
      fn(u - e, vn, b)
      du.subVectors(a, b)
      fn(u, vn + e, a)
      fn(u, vn - e, b)
      dv.subVectors(a, b)
      du.cross(dv).normalize()
      normals.push(du.x, du.y, du.z)
    }
  }
  const row = uSegments + 1
  for (let j = 0; j < vSegments; j++) {
    for (let i = 0; i < uSegments; i++) {
      const k = j * row + i
      indices.push(k, k + 1, k + row, k + 1, k + row + 1, k + row)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

/** A rounded lip, so the two halves catch the light where they meet. */
export const lip = (distance: number) => 0.022 * Math.exp(-distance / 0.014)

export function bottomPoint(phi: number, t: number, out: THREE.Vector3, offset = 0) {
  const angle = t * (Math.PI / 2)
  const drop = Math.sin(angle)
  const r = Math.pow(Math.cos(angle), 0.62) - lip(drop * 0.8) + offset
  const y = Math.max(-0.01 - 0.8 * drop, BASE_Y)
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
}

/** A thin printed sleeve just outside the bottom half: ticks and numbers. */
const BAND_TOP = 0.035
const BAND_BOTTOM = 0.4
export function createBandGeometry() {
  return surfaceGeometry(
    (u, v, out) => {
      const t = THREE.MathUtils.lerp(BAND_BOTTOM, BAND_TOP, v)
      bottomPoint(u * Math.PI * 2, t, out, 0.003)
    },
    180,
    16,
  )
}

/** Minute marks and numbers, printed the way a kitchen timer has them. */
export function createBandTexture(anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 288
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.font = '500 122px "Helvetica Neue", Arial, sans-serif'
  for (let minute = 0; minute < 60; minute++) {
    // Numbers climb to the left, so the dial turns left as time runs out.
    const x = (1 - minute / 60) * canvas.width
    const major = minute % 5 === 0
    const w = major ? 22 : 8
    const h = major ? 72 : 44
    for (const wrap of [0, -canvas.width]) {
      g.fillRect(x + wrap - w / 2, 14, w, h)
      if (major) g.fillText(String(minute), x + wrap, 208)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.anisotropy = anisotropy
  return texture
}
