import * as THREE from 'three'
import { bottomPoint, lip, surfaceGeometry } from '../src/scene/dialShape.ts'

/**
 * The tomato is drawn from formulas rather than a model file, so its
 * proportions can be tuned right here. Radius is 1 at the seam (y = 0).
 */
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

const smoothstep = THREE.MathUtils.smoothstep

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

export function createTopGeometry() {
  return surfaceGeometry(
    (u, v, out) => topPoint(u * Math.PI * 2, Math.pow(v, 1.6), out),
    360,
    120,
  )
}

export function createBottomGeometry() {
  return surfaceGeometry((u, v, out) => bottomPoint(u * Math.PI * 2, 1 - v, out), 160, 96)
}

/** The arrow, wrapped onto the front of the top half. */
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
  return surfaceGeometry(place, 72, 80)
}

export const createLeafGeometries = () => LEAVES.map((_, i) => createLeafGeometry(i))

/** A short stem that flares out at the foot, so it flows into the leaves. */
export function createStemGeometry() {
  const foot = TOP_HEIGHT - DIMPLE_DEPTH + 0.02
  const height = 0.23
  return surfaceGeometry(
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
}
