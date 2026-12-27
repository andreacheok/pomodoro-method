import * as THREE from 'three'

/**
 * The tomato is drawn from formulas rather than a model file, so its
 * proportions can be tuned right here. Radius is 1 at the seam (y = 0).
 */
export const BASE_Y = -0.74
const TOP_HEIGHT = 0.68
const DIMPLE_DEPTH = 0.2
const GROOVE_DEPTH = 0.15
/** Where the creases run, in degrees. Uneven on purpose: real ones never match. */
const CREASES = [31, 84, 150, 203, 268, 327].map(THREE.MathUtils.degToRad)
const CREASE_STRENGTH = [1, 0.72, 0.95, 0.8, 1.05, 0.78]

export const LEAVES = [
  { phi: 0.35, length: 0.66, width: 0.1 },
  { phi: 1.45, length: 0.56, width: 0.088 },
  { phi: 2.5, length: 0.68, width: 0.094 },
  { phi: 3.6, length: 0.58, width: 0.1 },
  { phi: 4.55, length: 0.67, width: 0.09 },
  { phi: 5.5, length: 0.6, width: 0.098 },
]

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

const angleBetween = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** 0 on the crown of a lobe, about 1 in the crease between two lobes. */
function crease(phi: number) {
  let total = 0
  CREASES.forEach((at, i) => {
    const d = angleBetween(phi, at)
    const narrow = Math.exp(-Math.sqrt(d * d + 0.0025) / 0.17) * 1.34
    total += CREASE_STRENGTH[i] * narrow
  })
  return total
}

function topPoint(phi: number, t: number, out: THREE.Vector3) {
  const angle = t * (Math.PI / 2)
  const ring = Math.pow(Math.cos(angle), 0.82)
  const rise = Math.pow(Math.sin(angle), 0.95)
  // Creases fade out towards the seam and right at the stem.
  const strength = crease(phi) * smoothstep(rise, 0.12, 0.8) * smoothstep(ring, 0, 0.3)
  const r = ring * (1 - GROOVE_DEPTH * strength) - lip(rise * TOP_HEIGHT)
  // A slightly lopsided body, like something moulded from a real tomato.
  const lopsided = 1 + 0.035 * rise * Math.sin(phi + 0.8)
  const dimple = DIMPLE_DEPTH * Math.exp(-Math.pow(ring / 0.33, 2))
  const y = 0.01 + TOP_HEIGHT * rise * lopsided * (1 - GROOVE_DEPTH * 1.1 * strength) - dimple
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

const leafHalfWidth = (s: number, width: number) =>
  width * Math.max(Math.pow(Math.sin(Math.PI * Math.pow(s * 0.985 + 0.015, 0.62)), 0.9), 0) +
  0.012 * (1 - s)

/** Soft shade where light can't reach: under the leaves and down the creases. */
function shadeTop(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const y = position.getY(i)
    let light = 1 - 0.4 * Math.min(1, crease(Math.atan2(x, z))) * smoothstep(y, 0.1, 0.5)
    light *= 1 - 0.45 * Math.exp(-Math.pow(Math.hypot(x, z) / 0.2, 2))
    // Leaf shadows fall away from the lamp, which is behind on the left.
    const sx = x - 0.05
    const sz = z - 0.045
    for (const leaf of LEAVES) {
      const along = sx * Math.sin(leaf.phi) + sz * Math.cos(leaf.phi)
      const side = Math.abs(sx * Math.cos(leaf.phi) - sz * Math.sin(leaf.phi))
      const s = along / leaf.length
      if (s < -0.05 || s > 1.12) continue
      const half = leafHalfWidth(THREE.MathUtils.clamp(s, 0, 1), leaf.width)
      const blur = 0.035 + 0.05 * Math.max(s, 0)
      const cover = 1 - smoothstep(side, half - blur * 0.5, half + blur)
      light *= 1 - 0.62 * cover * (1 - smoothstep(s, 0.85, 1.12))
    }
    light *= 1 - 0.35 * Math.exp(-Math.max(y, 0) / 0.02)
    colors.push(light, light, light)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
}

export function createTopGeometry() {
  const geometry = surfaceGeometry(
    (u, v, out) => topPoint(u * Math.PI * 2, Math.pow(v, 1.6), out),
    360,
    120,
  )
  shadeTop(geometry)
  return geometry
}

export function createBottomGeometry() {
  const geometry = surfaceGeometry(
    (u, v, out) => bottomPoint(u * Math.PI * 2, 1 - v, out),
    160,
    96,
  )
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    // Darker towards the table, and just under the lip of the top half.
    const light =
      (0.5 + 0.5 * smoothstep(y, BASE_Y, -0.3)) * (1 - 0.4 * Math.exp(y / 0.025))
    colors.push(light, light, light)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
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
      const half = leafHalfWidth(s, width)
      const along = 0.03 + s * length
      const bend = 0.06 * Math.sin(s * Math.PI * 0.9) * Math.sin(phi * 3)
      const side = across * half + bend
      const x = sin * along + cos * side
      const z = cos * along - sin * side
      const surface = topHeightAt(phi, along)
      const vein = 0.004 * Math.cos(across * Math.PI * 5) * (1 - s)
      const fold = 0.4 * half * (Math.abs(across) - 0.5) + vein
      const lift = 0.03 + 0.045 * Math.sin(s * Math.PI) + 0.06 * s * s * (1 + Math.sin(phi * 5))
      out.set(x, surface + lift + fold, z)
    },
    24,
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

/**
 * Fine grain for the metal: faint streaks running round the body, as if it was
 * polished on a wheel. Used for both roughness and tiny bumps.
 */
export function createGrainTexture() {
  const width = 512
  const height = 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  const image = g.createImageData(width, height)
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 0; y < height; y++) {
    const line = random()
    let streak = random()
    for (let x = 0; x < width; x++) {
      if (random() < 0.035) streak = random()
      const value = 150 + 50 * (line - 0.5) + 80 * (streak - 0.5) + 40 * (random() - 0.5)
      image.data.set([value, value, value, 255], (y * width + x) * 4)
    }
  }
  g.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 2)
  texture.anisotropy = 8
  return texture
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
