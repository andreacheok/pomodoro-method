import * as THREE from 'three'

/**
 * The tomato is drawn from formulas rather than a model file, so its
 * proportions can be tuned right here. Radius is 1 at the seam (y = 0).
 */
export const BASE_Y = -0.74
const TOP_HEIGHT = 0.68
const DIMPLE_DEPTH = 0.2
const LOBES = 6
const GROOVE_DEPTH = 0.13

type Surface = (u: number, v: number, out: THREE.Vector3) => void

/** Builds a smooth mesh from a function of u and v (both 0 to 1). */
function surfaceGeometry(fn: Surface, uSegments: number, vSegments: number) {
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

const smoothstep = THREE.MathUtils.smoothstep

/** A rounded lip, so the two halves catch the light where they meet. */
const lip = (distance: number) => 0.022 * Math.exp(-distance / 0.014)

/** 0 on the crown of a lobe, 1 in the crease between two lobes. */
function crease(phi: number) {
  const c = Math.cos((phi * LOBES) / 2)
  return Math.pow(Math.max(0, 1 - Math.sqrt(c * c + 0.004)), 1.7)
}

function topPoint(phi: number, t: number, out: THREE.Vector3) {
  const angle = t * (Math.PI / 2)
  const ring = Math.pow(Math.cos(angle), 0.82)
  const rise = Math.pow(Math.sin(angle), 0.95)
  // Creases fade out towards the seam and right at the stem.
  const strength = crease(phi) * smoothstep(rise, 0.12, 0.8) * smoothstep(ring, 0, 0.3)
  const r = ring * (1 - GROOVE_DEPTH * strength) - lip(rise * TOP_HEIGHT)
  const dimple = DIMPLE_DEPTH * Math.exp(-Math.pow(ring / 0.33, 2))
  const y = 0.01 + TOP_HEIGHT * rise * (1 - GROOVE_DEPTH * 1.1 * strength) - dimple
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
}

/** Height of the top half at a given distance from the centre. */
function topHeightAt(phi: number, radius: number) {
  let low = 0
  let high = 1
  const p = new THREE.Vector3()
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    topPoint(phi, mid, p)
    if (Math.hypot(p.x, p.z) > radius) low = mid
    else high = mid
  }
  return p.y
}

function bottomPoint(phi: number, t: number, out: THREE.Vector3, offset = 0) {
  const angle = t * (Math.PI / 2)
  const drop = Math.sin(angle)
  const r = Math.pow(Math.cos(angle), 0.62) - lip(drop * 0.8) + offset
  const y = Math.max(-0.01 - 0.8 * drop, BASE_Y)
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
}

export function createTopGeometry() {
  return surfaceGeometry(
    (u, v, out) => topPoint(u * Math.PI * 2, Math.pow(v, 1.6), out),
    240,
    96,
  )
}

export function createBottomGeometry() {
  return surfaceGeometry(
    (u, v, out) => bottomPoint(u * Math.PI * 2, 1 - v, out),
    160,
    96,
  )
}

/** A thin printed sleeve just outside the bottom half: ticks and numbers. */
const BAND_TOP = 0.05
const BAND_BOTTOM = 0.44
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

/** The white arrow, wrapped onto the front of the top half. */
export function createArrowGeometry() {
  return surfaceGeometry(
    (u, v, out) => {
      const halfWidth = 0.075 * v
      const phi = (u - 0.5) * 2 * halfWidth
      topPoint(phi, THREE.MathUtils.lerp(0.035, 0.165, v), out)
      out.multiplyScalar(1.004)
    },
    12,
    12,
  )
}

export function createLeafGeometry(phi: number, length: number, width: number) {
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  return surfaceGeometry(
    (u, v, out) => {
      const across = (u - 0.5) * 2
      const s = THREE.MathUtils.clamp(v, 0, 1)
      const profile = Math.pow(Math.sin(Math.PI * Math.pow(s * 0.985 + 0.015, 0.62)), 0.9)
      const half = width * Math.max(profile, 0) + 0.012 * (1 - s)
      const along = 0.03 + s * length
      const bend = 0.06 * Math.sin(s * Math.PI * 0.9) * Math.sin(phi * 3)
      const side = across * half + bend
      const x = sin * along + cos * side
      const z = cos * along - sin * side
      const surface = topHeightAt(phi, along)
      const fold = 0.35 * half * (Math.abs(across) - 0.5)
      const lift = 0.035 + 0.05 * Math.sin(s * Math.PI) + 0.07 * s * s
      out.set(x, surface + lift + fold, z)
    },
    12,
    36,
  )
}

export function createStemGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, TOP_HEIGHT - DIMPLE_DEPTH - 0.02, 0),
    new THREE.Vector3(0.005, TOP_HEIGHT - DIMPLE_DEPTH + 0.1, 0),
    new THREE.Vector3(0.035, TOP_HEIGHT - DIMPLE_DEPTH + 0.2, -0.01),
  ])
  const frames = 24
  const geometry = new THREE.TubeGeometry(curve, frames, 0.055, 20)
  // Flare the foot and the cut end so it isn't a plain pipe.
  const position = geometry.getAttribute('position')
  const centre = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const s = Math.floor(i / 21) / frames
    curve.getPointAt(s, centre)
    p.fromBufferAttribute(position, i).sub(centre)
    p.multiplyScalar(1 + 0.7 * Math.pow(1 - s, 3) + 0.25 * Math.pow(s, 6)).add(centre)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  const cap = new THREE.CircleGeometry(0.068, 20)
  const end = curve.getPointAt(1)
  cap.rotateX(-Math.PI / 2)
  cap.rotateZ(-0.25)
  cap.translate(end.x, end.y, end.z)
  return { tube: geometry, cap }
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
  g.font = '600 122px "Helvetica Neue", Arial, sans-serif'
  for (let minute = 0; minute < 60; minute++) {
    // Numbers climb to the left, so the dial turns left as time runs out.
    const x = (1 - minute / 60) * canvas.width
    const major = minute % 5 === 0
    const w = major ? 22 : 8
    const h = major ? 84 : 52
    for (const wrap of [0, -canvas.width]) {
      g.fillRect(x + wrap - w / 2, 14, w, h)
      if (major) g.fillText(String(minute), x + wrap, 226)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.anisotropy = anisotropy
  return texture
}
