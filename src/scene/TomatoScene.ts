import * as THREE from 'three'
import { createGroundShadow } from './groundShadow'
import { createStudioEnvironment } from './studio'
import {
  BASE_Y,
  createArrowGeometry,
  createBandGeometry,
  createBandTexture,
  createBottomGeometry,
  createLeafGeometry,
  createStemGeometry,
  createTopGeometry,
} from './tomatoShape'

/** How far above the table the camera sits. Higher hides the numbers. */
const CAMERA_ELEVATION = THREE.MathUtils.degToRad(33)
const CAMERA_DISTANCE = 9
/** The canvas is this many times wider than the tomato, to fit the shadow. */
export const CANVAS_SCALE = 1.7

const RED = 0xd4100c
const GREEN = 0x0f8a4a
const STEM = 0x0a3d24
const MAX_TILT = THREE.MathUtils.degToRad(7)
const RADIANS_PER_MINUTE = (Math.PI * 2) / 60

class Spring {
  value = 0
  velocity = 0
  target = 0
  private stiffness: number
  private damping: number
  constructor(stiffness: number, damping: number) {
    this.stiffness = stiffness
    this.damping = damping
  }
  step(dt: number) {
    const force = (this.target - this.value) * this.stiffness - this.velocity * this.damping
    this.velocity += force * dt
    this.value += this.velocity * dt
  }
  get resting() {
    return Math.abs(this.velocity) < 1e-3 && Math.abs(this.target - this.value) < 1e-4
  }
}

/** Everything 3D about the timer. React tells it what to show. */
export class TomatoScene {
  reducedMotion = false

  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private tomato = new THREE.Group()
  private dial = new THREE.Group()
  private leaves = new THREE.Group()
  private shadow = createGroundShadow()
  private environment: THREE.WebGLRenderTarget
  private raycaster = new THREE.Raycaster()
  private solid: THREE.Object3D[] = []

  private squish = new Spring(520, 17)
  private leafSquish = new Spring(260, 11)
  private tiltX = new Spring(120, 15)
  private tiltZ = new Spring(120, 15)
  private rattle = 0
  private minutes = 0
  private targetMinutes = 0
  private dragging = false
  private dirty = true
  private frame = 0
  private last = 0
  private clock = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setClearAlpha(0)
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1

    const half = CANVAS_SCALE
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 30)
    this.camera.position.set(
      0,
      Math.sin(CAMERA_ELEVATION) * CAMERA_DISTANCE,
      Math.cos(CAMERA_ELEVATION) * CAMERA_DISTANCE,
    )
    this.camera.lookAt(0, -0.05, 0)

    this.environment = createStudioEnvironment(this.renderer)
    this.scene.environment = this.environment.texture
    this.build()
    this.frame = requestAnimationFrame(this.loop)
  }

  private build() {
    const red = new THREE.MeshPhysicalMaterial({
      color: RED,
      metalness: 1,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.08,
    })
    const green = new THREE.MeshPhysicalMaterial({
      color: GREEN,
      metalness: 1,
      roughness: 0.3,
      clearcoat: 0.3,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
    })
    const stemGreen = green.clone()
    stemGreen.color.set(STEM)
    const paint = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      emissive: 0xffffff,
      emissiveIntensity: 0.25,
    })
    const print = paint.clone()
    print.transparent = true
    print.depthWrite = false
    print.map = createBandTexture(this.renderer.capabilities.getMaxAnisotropy())
    print.polygonOffset = true
    print.polygonOffsetFactor = -2

    const top = new THREE.Mesh(createTopGeometry(), red)
    const bottom = new THREE.Mesh(createBottomGeometry(), red)
    const band = new THREE.Mesh(createBandGeometry(), print)
    const arrow = new THREE.Mesh(createArrowGeometry(), paint)
    arrow.material.side = THREE.DoubleSide
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.968, 0.968, 0.06, 96, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x1a0202, roughness: 0.9 }),
    )
    this.dial.add(bottom, band)

    const leafCount = 6
    for (let i = 0; i < leafCount; i++) {
      const wobble = Math.sin(i * 2.7)
      const phi = ((i + 0.5) / leafCount) * Math.PI * 2 + wobble * 0.13
      this.leaves.add(
        new THREE.Mesh(createLeafGeometry(phi, 0.6 + wobble * 0.06, 0.092), green),
      )
    }
    const stem = createStemGeometry()
    this.leaves.add(new THREE.Mesh(stem.tube, stemGreen), new THREE.Mesh(stem.cap, stemGreen))

    this.solid = [top, bottom, this.leaves]
    const body = new THREE.Group()
    body.position.y = -BASE_Y // pivot on the table, so it squashes downwards
    body.add(top, core, arrow, this.dial, this.leaves)
    this.tomato.position.y = BASE_Y
    this.tomato.add(body)
    this.scene.add(this.tomato, this.shadow.mesh)
  }

  setSize(cssPixels: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(cssPixels, cssPixels, false)
    this.dirty = true
  }

  setMinutes(minutes: number) {
    this.targetMinutes = minutes
  }

  /** Jump straight to a time, with no winding. */
  snapMinutes(minutes: number) {
    this.targetMinutes = minutes
    this.minutes = minutes
    this.dirty = true
  }

  setDragging(dragging: boolean) {
    this.dragging = dragging
  }

  press() {
    this.squish.target = this.reducedMotion ? 0.03 : 0.1
  }

  release() {
    this.squish.target = 0
    if (!this.reducedMotion) this.squish.velocity -= 1.2
  }

  /** x and y run from -1 to 1 across the tomato. Null when the cursor leaves. */
  lookAt(point: { x: number; y: number } | null) {
    const still = !point || this.reducedMotion
    this.tiltX.target = still ? 0 : -point.y * MAX_TILT
    this.tiltZ.target = still ? 0 : -point.x * MAX_TILT
  }

  ring() {
    if (!this.reducedMotion) this.rattle = 1
  }

  /** True when a point on the canvas (-1 to 1, y up) is on the tomato. */
  hits(x: number, y: number) {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera)
    return this.raycaster.intersectObjects(this.solid, true).length > 0
  }

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop)
    const dt = Math.min((now - this.last) / 1000, 1 / 20)
    this.last = now
    this.clock += dt

    const springs = [this.squish, this.leafSquish, this.tiltX, this.tiltZ]
    this.leafSquish.target = this.squish.value
    const steps = 4
    for (let i = 0; i < steps; i++) springs.forEach((s) => s.step(dt / steps))

    const gap = this.targetMinutes - this.minutes
    const speed = this.reducedMotion ? 1000 : this.dragging ? 45 : 7
    const nextMinutes = this.minutes + gap * (1 - Math.exp(-dt * speed))
    // Creeping dial: only redraw once it has moved enough to see.
    const dialMoved = Math.abs(gap) > 0.004
    if (dialMoved) this.minutes = nextMinutes

    this.rattle = Math.max(0, this.rattle - dt / 0.95)
    const moving = dialMoved || this.rattle > 0 || springs.some((s) => !s.resting)
    if (moving) this.dirty = true
    if (!this.dirty) return
    this.dirty = moving
    this.pose()
    this.renderer.render(this.scene, this.camera)
  }

  private pose() {
    const s = this.squish.value
    const shake = Math.sqrt(this.rattle) * Math.min(1, (1 - this.rattle) * 12)
    const hop = shake * 0.035 * Math.abs(Math.sin(this.clock * 38))

    this.tomato.scale.set(1 + s * 0.55, 1 - s, 1 + s * 0.55)
    this.tomato.position.y = BASE_Y + hop
    this.tomato.rotation.set(
      this.tiltX.value,
      shake * 0.05 * Math.sin(this.clock * 61),
      this.tiltZ.value + shake * 0.05 * Math.sin(this.clock * 76),
    )
    // Leaves arrive a moment after the body, which makes it feel soft.
    const lag = this.leafSquish.value - s
    this.leaves.scale.set(1 + lag * 0.5, 1 - lag * 1.1, 1 + lag * 0.5)
    this.dial.rotation.y = this.minutes * RADIANS_PER_MINUTE

    const { uCenter, uRadii, uLift } = this.shadow.material.uniforms
    const centre = -BASE_Y * (1 - s)
    uCenter.value.set(
      -Math.sin(this.tomato.rotation.z) * centre,
      BASE_Y + hop + centre,
      Math.sin(this.tomato.rotation.x) * centre,
    )
    uRadii.value.set(1 + s * 0.55, centre, 1 + s * 0.55)
    uLift.value = hop
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      const material = object.material as THREE.Material & { map?: THREE.Texture | null }
      material.map?.dispose()
      material.dispose()
    })
    this.environment.dispose()
    this.renderer.dispose()
  }
}
