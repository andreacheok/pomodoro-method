import * as THREE from 'three'

/**
 * The tomato is drawn from formulas rather than a model file, so its
 * proportions can be tuned right here. Radius is 1 at the seam (y = 0).
 */
export const BASE_Y = -0.74
const TOP_HEIGHT = 0.68
const DIMPLE_DEPTH = 0.2
const GROOVE_DEPTH = 0.055
/** Where the creases run, in degrees. Uneven on purpose: real ones never match. */
const CREASES = [31, 84, 150, 203, 268, 327].map(THREE.MathUtils.degToRad)
const CREASE_STRENGTH = [1, 0.72, 0.95, 0.8, 1.05, 0.78]

/**
 * The leaves lie over the shoulders of the tomato like a real calyx: slim,
 * tapering and all a bit different. Reach and width are in tomato radii, curl
 * bends a leaf sideways, and lift is how far its tip stands off the body.
 */
const LEAVES = [
  { phi: 0.3, reach: 0.78, width: 0.108, curl: 0.3, lift: 0.015 },
  { phi: 1.5, reach: 0.68, width: 0.096, curl: -0.26, lift: 0.025 },
  { phi: 2.72, reach: 0.72, width: 0.104, curl: 0.24, lift: 0.03 },
  { phi: 3.98, reach: 0.7, width: 0.094, curl: -0.3, lift: 0.025 },
  { phi: 5.2, reach: 0.8, width: 0.106, curl: -0.22, lift: 0.02 },
]
/** Inside this radius the leaves melt together around the stem. */
const HUB = 0.2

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
    const narrow = Math.exp(-Math.sqrt(d * d + 0.012) / 0.2) * 1.7
    total += CREASE_STRENGTH[i] * narrow
  })
  return total
}

function topPoint(phi: number, t: number, out: THREE.Vector3, creased = true) {
  const angle = t * (Math.PI / 2)
  const ring = Math.pow(Math.cos(angle), 0.82)
  const rise = Math.pow(Math.sin(angle), 0.95)
  // Creases fade out towards the seam and right at the stem.
  const strength = (creased ? crease(phi) : 0.2) * smoothstep(rise, 0.12, 0.8) * smoothstep(ring, 0, 0.3)
  const r = ring * (1 - GROOVE_DEPTH * strength) - lip(rise * TOP_HEIGHT)
  // A slightly lopsided body, like something moulded from a real tomato.
  const lopsided = 1 + 0.035 * rise * Math.sin(phi + 0.8)
  const dimple = DIMPLE_DEPTH * Math.exp(-Math.pow(ring / 0.33, 2))
  const y = 0.01 + TOP_HEIGHT * rise * lopsided * (1 - GROOVE_DEPTH * 1.1 * strength) - dimple
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
  return out
}

/** A point on the top half and its normal, ignoring creases: leaves bridge them. */
function topSurfaceAt(phi: number, radius: number, point: THREE.Vector3, normal: THREE.Vector3) {
  let low = 0
  let high = 1
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    topPoint(phi, mid, point, false)
    if (Math.hypot(point.x, point.z) > radius) low = mid
    else high = mid
  }
  const t = THREE.MathUtils.clamp(low, 0.01, 0.99)
  const inner = topPoint(phi, t + 0.01, new THREE.Vector3(), false)
  const outer = topPoint(phi, t - 0.01, new THREE.Vector3(), false)
  const run = Math.hypot(outer.x, outer.z) - Math.hypot(inner.x, inner.z)
  const fall = inner.y - outer.y
  // Near the stem the body dips, so ease to straight up instead of inwards.
  const lean = smoothstep(radius, 0.15, 0.45) * fall
  normal.set(Math.sin(phi) * lean, run, Math.cos(phi) * lean).normalize()
}

function bottomPoint(phi: number, t: number, out: THREE.Vector3, offset = 0) {
  const angle = t * (Math.PI / 2)
  const drop = Math.sin(angle)
  const r = Math.pow(Math.cos(angle), 0.62) - lip(drop * 0.8) + offset
  const y = Math.max(-0.01 - 0.8 * drop, BASE_Y)
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
}

const signedAngle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

type Leaf = (typeof LEAVES)[number]

/** How far along a leaf a radius is: 0 at the hub, 1 at the tip. */
const alongLeaf = (leaf: Leaf, radius: number) => (radius - HUB) / (leaf.reach - HUB)

/** Half the width of a leaf: full near the stem, then a long taper to a point. */
function leafHalfWidth(leaf: Leaf, along: number) {
  const a = THREE.MathUtils.clamp(along, 0, 1)
  return leaf.width * Math.pow(1 - a, 0.8) * (1 + 0.55 * a)
}

const leafDirection = (leaf: Leaf, along: number) =>
  leaf.phi + leaf.curl * Math.pow(Math.max(along, 0), 1.6)

/** Roughly how far a spot on the body is from the nearest leaf edge. */
function distanceToLeaves(x: number, z: number) {
  const radius = Math.hypot(x, z)
  const phi = Math.atan2(x, z)
  let nearest = radius - HUB
  for (const leaf of LEAVES) {
    const along = alongLeaf(leaf, radius)
    const sideways =
      Math.abs(signedAngle(phi, leafDirection(leaf, Math.min(along, 1)))) * radius -
      leafHalfWidth(leaf, along)
    const beyond = Math.max(0, radius - leaf.reach)
    nearest = Math.min(nearest, Math.max(sideways, 0) + beyond)
  }
  return nearest
}

/** Soft shade where light can't reach: beside the leaves and down the creases. */
function shadeTop(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const y = position.getY(i)
    let light = 1 - 0.1 * Math.min(1, crease(Math.atan2(x, z))) * smoothstep(y, 0.1, 0.5)
    // Leaf shadows fall away from the lamp, which is behind on the left.
    light *= 1 - 0.3 * Math.exp(-Math.max(distanceToLeaves(x - 0.03, z - 0.025), 0) / 0.04)
    light *= 1 - 0.25 * Math.exp(-Math.max(y, 0) / 0.02)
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
      (0.34 + 0.66 * smoothstep(y, BASE_Y - 0.04, -0.2)) * (1 - 0.25 * Math.exp(y / 0.025))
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

/**
 * One leaf, laid over the body. Its edges sink just below the surface so it
 * grows out of the metal, and the tip stands a little proud.
 */
function createLeafGeometry(index: number) {
  const leaf = LEAVES[index]
  const gap = (step: number) => {
    const other = LEAVES[(index + step + LEAVES.length) % LEAVES.length]
    return Math.abs(signedAngle(other.phi, leaf.phi)) / 2
  }
  const sectors = [gap(-1), gap(1)]
  const point = new THREE.Vector3()
  const normal = new THREE.Vector3()

  const place = (u: number, v: number, out: THREE.Vector3) => {
    // Across the leaf and a little past each edge, where a skirt drops into the body.
    const across = (u - 0.5) * 2.5
    const side = THREE.MathUtils.clamp(across, -1, 1)
    const skirt = Math.max(0, Math.abs(across) - 1) / 0.25
    const radius = leaf.reach - v * (leaf.reach - 0.01) // tip to stem, so it faces out
    const along = alongLeaf(leaf, radius)
    const a = Math.max(along, 0)
    // By the stem a leaf fills its share of the circle, so neighbours join up.
    const half = Math.min(leafHalfWidth(leaf, along) / radius, sectors[side < 0 ? 0 : 1] * 1.04)
    const phi = leafDirection(leaf, along) + side * half

    const dome = Math.pow(Math.max(0, 1 - side * side), 0.7)
    const vein = 0.16 * Math.exp(-Math.pow(side / 0.16, 2)) * smoothstep(a, 0.02, 0.2) * (1 - a)
    const blade = 0.07 * (1 - 0.6 * a) * dome * (1 - vein) + 0.004
    const joined = 0.052 + 0.012 * dome
    const raised = THREE.MathUtils.lerp(joined, blade, smoothstep(radius, 0.1, 0.27))
    // Rounds the very tip down into the body.
    const tip = Math.sqrt(Math.max(0, 1 - Math.pow(a, 10)))
    const height = (raised + leaf.lift * Math.pow(a, 2.2) + 0.06) * tip - 0.06 - 0.08 * skirt
    topSurfaceAt(phi, radius, point, normal)
    out.copy(point).addScaledVector(normal, height)
  }
  const geometry = surfaceGeometry(place, 72, 80)
  const uv = geometry.getAttribute('uv')
  const colors: number[] = []
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const side = Math.min(1, Math.abs(u - 0.5) * 2.5)
    const light = (1 - 0.18 * Math.pow(side, 6)) * (0.82 + 0.18 * smoothstep(1 - v, 0.12, 0.35))
    colors.push(light, light, light)
    uv.setXY(i, v * 0.3, u * 0.1) // brushed along its length, not across
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

export const createLeafGeometries = () => LEAVES.map((_, i) => createLeafGeometry(i))

/** A short stem that flares out at the foot, so it flows into the leaves. */
export function createStemGeometry() {
  const foot = TOP_HEIGHT - DIMPLE_DEPTH + 0.02
  const height = 0.23
  const geometry = surfaceGeometry(
    (u, v, out) => {
      const phi = u * Math.PI * 2
      // The last stretch folds over the rounded end and in to the centre.
      const rise = Math.min(v / 0.8, 1)
      const cap = Math.max(0, (v - 0.8) / 0.2)
      const flute = 1 + 0.03 * Math.cos(phi * 5) * (1 - cap)
      const radius =
        (0.042 + 0.1 * Math.exp(-rise * 5) + 0.012 * Math.pow(rise, 3)) *
        flute *
        Math.cos((cap * Math.PI) / 2)
      const bend = 0.075 * rise * rise
      out.set(
        Math.sin(phi) * radius + bend,
        foot + height * rise + 0.022 * Math.sin((cap * Math.PI) / 2) - Math.sin(phi) * radius * 0.35 * rise,
        Math.cos(phi) * radius + bend * 0.3,
      )
    },
    80,
    60,
  )
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const light = 0.75 + 0.25 * smoothstep(position.getY(i), foot, foot + 0.12)
    colors.push(light, light, light)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

/**
 * Fine grain for the metal: faint streaks running round the body, as if it was
 * polished on a wheel. Used for both roughness and tiny bumps.
 */
export function createGrainTexture() {
  const width = 512
  const height = 1024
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
      if (random() < 0.012) streak = random()
      const value = 190 + 70 * (line - 0.5) + 40 * (streak - 0.5) + 14 * (random() - 0.5)
      image.data.set([value, value, value, 255], (y * width + x) * 4)
    }
  }
  g.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2, 4)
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
