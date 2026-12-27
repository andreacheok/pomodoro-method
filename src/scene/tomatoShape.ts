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
 * The leaves are one solid star, cast together with the stem. Each has its own
 * direction, reach, sideways curl and how far its tip lifts off the body.
 */
const LEAVES = [
  { phi: 0.42, reach: 0.72, curl: 0.16, lift: 0.1 },
  { phi: 1.62, reach: 0.62, curl: -0.12, lift: 0.05 },
  { phi: 2.78, reach: 0.7, curl: 0.14, lift: 0.12 },
  { phi: 4.12, reach: 0.64, curl: -0.18, lift: 0.07 },
  { phi: 5.32, reach: 0.74, curl: 0.12, lift: 0.09 },
]
/** Inside this radius the leaves are joined into one piece. */
const HUB = 0.17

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
  const strength = (creased ? crease(phi) : 0.12) * smoothstep(rise, 0.12, 0.8) * smoothstep(ring, 0, 0.3)
  const r = ring * (1 - GROOVE_DEPTH * strength) - lip(rise * TOP_HEIGHT)
  // A slightly lopsided body, like something moulded from a real tomato.
  const lopsided = 1 + 0.035 * rise * Math.sin(phi + 0.8)
  const dimple = DIMPLE_DEPTH * Math.exp(-Math.pow(ring / 0.33, 2))
  const y = 0.01 + TOP_HEIGHT * rise * lopsided * (1 - GROOVE_DEPTH * 1.1 * strength) - dimple
  out.set(Math.sin(phi) * Math.max(r, 0), y, Math.cos(phi) * Math.max(r, 0))
}

/** Height of the top half, ignoring creases, at a distance from the centre. */
function topHeightAt(phi: number, radius: number) {
  let low = 0
  let high = 1
  const p = new THREE.Vector3()
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    topPoint(phi, mid, p, false)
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

const signedAngle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** The leaf a direction belongs to, and how far off its midrib it is (0 to 1). */
function leafAt(phi: number) {
  let index = 0
  let offset = Infinity
  LEAVES.forEach((leaf, i) => {
    const d = signedAngle(phi, leaf.phi)
    if (Math.abs(d) < Math.abs(offset)) {
      offset = d
      index = i
    }
  })
  const next = LEAVES[(index + (offset > 0 ? 1 : LEAVES.length - 1)) % LEAVES.length]
  const half = Math.abs(signedAngle(next.phi, LEAVES[index].phi)) / 2
  return { leaf: LEAVES[index], across: Math.min(1, Math.abs(offset) / half), half }
}

const POINTINESS = 1.55
/** How wide a leaf is at a distance along it, as a share of its full sector. */
const leafWidth = (along: number) => 1 - Math.pow(THREE.MathUtils.clamp(along, 0, 1), 1 / POINTINESS)

/** Soft shade where light can't reach: under the leaves and down the creases. */
function shadeTop(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const y = position.getY(i)
    let light = 1 - 0.14 * Math.min(1, crease(Math.atan2(x, z))) * smoothstep(y, 0.1, 0.5)
    light *= 1 - 0.45 * Math.exp(-Math.pow(Math.hypot(x, z) / 0.2, 2))
    // Leaf shadows fall away from the lamp, which is behind on the left.
    const sx = x - 0.05
    const sz = z - 0.045
    const radius = Math.hypot(sx, sz)
    const { leaf, across, half } = leafAt(Math.atan2(sx, sz))
    const along = (radius - HUB) / (leaf.reach - HUB)
    const past = (across - leafWidth(along)) * half * radius + Math.max(0, along - 1) * 0.3
    const blur = 0.03 + 0.07 * THREE.MathUtils.clamp(along, 0, 1)
    light *= 1 - 0.5 * (1 - smoothstep(past, -blur * 0.4, blur))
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
      (0.62 + 0.38 * smoothstep(y, BASE_Y, -0.35)) * (1 - 0.4 * Math.exp(y / 0.025))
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
 * One thick, domed leaf. Near the stem each leaf fills its whole sector, so
 * neighbours meet edge to edge and the five read as a single casting.
 */
function createLeafGeometry(index: number) {
  const TOP = 0.7 // u up to here crosses the top side, then returns underneath
  const leaf = LEAVES[index]
  const gap = (step: number) => {
    const other = LEAVES[(index + step + LEAVES.length) % LEAVES.length]
    return Math.abs(signedAngle(other.phi, leaf.phi)) / 2
  }
  const halves = [gap(-1), gap(1)]

  const place = (u: number, v: number, out: THREE.Vector3) => {
    const under = u > TOP
    const side = under
      ? Math.cos(((u - TOP) / (1 - TOP)) * Math.PI)
      : -Math.cos((u / TOP) * Math.PI)
    const radius = 0.004 + v * (leaf.reach - 0.004)
    const along = Math.max(0, (radius - HUB) / (leaf.reach - HUB))
    const half = halves[side < 0 ? 0 : 1] * leafWidth(along)
    const phi = leaf.phi + side * half + leaf.curl * along * along

    const full = 0.1 * (1 - 0.68 * along) * Math.sqrt(1 - Math.pow(along, 6))
    const dome = Math.sqrt(Math.max(0, 1 - side * side))
    const rib = 0.32 * Math.exp(-Math.sqrt(side * side + 0.003) / 0.22)
    const hub = 0.045 * Math.exp(-Math.pow(radius / 0.13, 2))
    const lift = leaf.lift * Math.pow(along, 1.8)
    const height = under
      ? -dome * (0.05 - 0.035 * along)
      : full * (dome * 0.75 + rib * dome) + hub
    out.set(
      Math.sin(phi) * radius,
      topHeightAt(phi, radius) + lift + height,
      Math.cos(phi) * radius,
    )
  }
  const geometry = surfaceGeometry(place, 80, 72)
  const uv = geometry.getAttribute('uv')
  const colors: number[] = []
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const side = Math.cos((Math.min(u, TOP) / TOP) * Math.PI)
    // Dark where two leaves meet by the stem, and underneath.
    const valley = Math.pow(side, 4) * (1 - smoothstep(v, 0.2, 0.55))
    const light = u > TOP ? 0.3 : (1 - 0.6 * valley) * (0.6 + 0.4 * smoothstep(v, 0.1, 0.3))
    colors.push(light, light, light)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

export const createLeafGeometries = () => LEAVES.map((_, i) => createLeafGeometry(i))

/** A fluted stem that flares out at the foot, so it flows into the leaves. */
export function createStemGeometry() {
  const foot = TOP_HEIGHT - DIMPLE_DEPTH + 0.02
  const height = 0.25
  const geometry = surfaceGeometry(
    (u, v, out) => {
      const phi = u * Math.PI * 2
      // The last stretch folds over the rounded end and in to the centre.
      const rise = Math.min(v / 0.8, 1)
      const cap = Math.max(0, (v - 0.8) / 0.2)
      const flute = 1 + 0.07 * Math.cos(phi * 5) * (1 - cap)
      const radius =
        (0.058 + 0.11 * Math.exp(-rise * 6.5) + 0.01 * Math.pow(rise, 4)) *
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
    const light = 0.45 + 0.55 * smoothstep(position.getY(i), foot, foot + 0.12)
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
