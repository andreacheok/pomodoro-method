import * as THREE from 'three'
import { createGroundShadow } from './groundShadow'
import { createStudioEnvironment } from './studio'
import {
  BASE_Y,
  createArrowGeometry,
  createBandGeometry,
  createBandTexture,
  createBottomGeometry,
  createGrainTexture,
  createLeafGeometries,
  createStemGeometry,
  createTopGeometry,
} from './tomatoShape'

/** How far above the table the camera sits. Higher hides the numbers. */
const CAMERA_ELEVATION = THREE.MathUtils.degToRad(34)
/** A wide lens up close gives depth: near things swell, far things shrink. */
const CAMERA_FOV = 36
const CAMERA_DISTANCE = 5.5
/** The horizon leans a little, as if seen mid-swoop. */
const CAMERA_ROLL = THREE.MathUtils.degToRad(-6)
/** The tomato is turned so its arrow points off to one side. */
const RESTING_TURN = THREE.MathUtils.degToRad(-24)
/** The canvas is this many times wider than the tomato, to fit the shadow. */
export const CANVAS_SCALE = 1.7

/** The two metals to choose from. Print is the dial numbers and arrow. */
export const FINISHES = {
  steel: { body: 0xd2d0cd, leaves: 0xd2d0cd, print: 0x1b1a19, bounce: [0.1, 0.1, 0.1] },
  red: { body: 0x9a4e47, leaves: 0xd2d0cd, print: 0xf4f1ec, bounce: [0.2, 0.05, 0.04] },
} as const
export type Finish = keyof typeof FINISHES

const MAX_TILT = THREE.MathUtils.degToRad(9)
const MAX_TURN = THREE.MathUtils.degToRad(16)
const RADIANS_PER_MINUTE = (Math.PI * 2) / 60

/** What the tomato does when nobody touches it. */
export type Life = 'resting' | 'ticking' | 'still'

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
  private camera: THREE.PerspectiveCamera
  private tomato = new THREE.Group()
  private body = new THREE.Group()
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
  private turn = new Spring(70, 12)
  private height = new Spring(150, 11)
  private life: Life = 'resting'
  private rock = 0
  private rockAmount = 0
  private lastTick = 0
  private rattle = 0
  private minutes = 0
  private targetMinutes = 0
  private dragging = false
  private dirty = true
  private frame = 0
  private last = 0
  private clock = 0

  constructor(canvas: HTMLCanvasElement, finish: Finish) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setClearAlpha(0)
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 30)
    this.camera.up.set(Math.sin(CAMERA_ROLL), Math.cos(CAMERA_ROLL), 0)
    this.camera.position.set(
      0,
      Math.sin(CAMERA_ELEVATION) * CAMERA_DISTANCE,
      Math.cos(CAMERA_ELEVATION) * CAMERA_DISTANCE,
    )
    this.camera.lookAt(0, -0.12, 0)

    this.environment = createStudioEnvironment(this.renderer)
    this.scene.environment = this.environment.texture
    this.build(finish)
    this.frame = requestAnimationFrame(this.loop)
  }

  private build(finish: Finish) {
    const colors = FINISHES[finish]
    const grain = createGrainTexture()
    const metal = (color: number) =>
      new THREE.MeshPhysicalMaterial({
        color,
        metalness: 1,
        roughness: 0.4,
        roughnessMap: grain,
        bumpMap: grain,
        bumpScale: 0.08,
        // Brushed lines smear reflections across themselves, into upright bands.
        anisotropy: 0.55,
        anisotropyRotation: Math.PI / 2,
        vertexColors: true,
      })
    const bodyMetal = metal(colors.body)
    const leafMetal = metal(colors.leaves)
    leafMetal.side = THREE.DoubleSide
    const paint = new THREE.MeshStandardMaterial({
      color: colors.print,
      roughness: 0.7,
      side: THREE.DoubleSide,
    })
    const print = paint.clone()
    print.side = THREE.FrontSide
    print.transparent = true
    print.depthWrite = false
    print.map = createBandTexture(this.renderer.capabilities.getMaxAnisotropy())
    print.polygonOffset = true
    print.polygonOffsetFactor = -2
    this.shadow.material.uniforms.uBounce.value.set(...colors.bounce)

    const top = new THREE.Mesh(createTopGeometry(), bodyMetal)
    const bottom = new THREE.Mesh(createBottomGeometry(), bodyMetal)
    const band = new THREE.Mesh(createBandGeometry(), print)
    const arrow = new THREE.Mesh(createArrowGeometry(), paint)
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.977, 0.977, 0.06, 96, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.9 }),
    )
    this.dial.add(bottom, band)

    this.leaves.add(
      ...createLeafGeometries().map((leaf) => new THREE.Mesh(leaf, leafMetal)),
      new THREE.Mesh(createStemGeometry(), leafMetal),
    )

    this.solid = [top, bottom, this.leaves]
    const { body } = this
    body.position.y = -BASE_Y // pivot on the table, so it squashes downwards
    body.add(top, core, arrow, this.dial, this.leaves)
    this.tomato.position.y = BASE_Y
    this.tomato.add(body)
    // The lamp itself, high on the left. The studio panels do the rest.
    const lamp = new THREE.DirectionalLight(0xfffaf2, 0.9)
    lamp.position.set(-7, 6.5, 2)
    this.scene.add(this.tomato, this.shadow.mesh, lamp)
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

  /** Leans and turns towards a point. -1 to 1, or null to face front again. */
  lookAt(point: { x: number; y: number } | null) {
    const still = !point || this.reducedMotion
    this.tiltX.target = still ? 0 : -point.y * MAX_TILT
    this.tiltZ.target = still ? 0 : -point.x * MAX_TILT
    this.turn.target = still ? 0 : point.x * MAX_TURN
  }

  setLife(life: Life) {
    this.life = life
    this.lastTick = this.clock
  }

  /** Drops onto the page, spinning a little as it lands. */
  arrive() {
    if (this.reducedMotion) return
    this.height.value = 1.1
    this.turn.value = -1.5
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

    const springs = [
      this.squish,
      this.leafSquish,
      this.tiltX,
      this.tiltZ,
      this.turn,
      this.height,
    ]
    this.live(dt)
    this.leafSquish.target = this.squish.value
    const steps = 4
    for (let i = 0; i < steps; i++) {
      springs.forEach((s) => s.step(dt / steps))
      // Landing: bounce off the table and squash with the impact.
      if (this.height.value < 0 && this.height.velocity < 0) {
        this.squish.velocity -= this.height.velocity * 0.4
        this.height.value = 0
        this.height.velocity *= -0.28
      }
    }

    const gap = this.targetMinutes - this.minutes
    const speed = this.reducedMotion ? 1000 : this.dragging ? 45 : 7
    const nextMinutes = this.minutes + gap * (1 - Math.exp(-dt * speed))
    // Creeping dial: only redraw once it has moved enough to see.
    const dialMoved = Math.abs(gap) > 0.004
    if (dialMoved) this.minutes = nextMinutes

    this.rattle = Math.max(0, this.rattle - dt / 0.95)
    const moving = dialMoved || this.rattle > 0 || this.rockAmount > 0.001 || springs.some((s) => !s.resting)
    if (moving) this.dirty = true
    if (!this.dirty) return
    this.dirty = moving
    this.pose()
    this.renderer.render(this.scene, this.camera)
  }

  /** Small signs of life: a slow rock at rest, a tick-tock while running. */
  private live(dt: number) {
    const rocking = this.life === 'resting' && !this.reducedMotion
    this.rockAmount += ((rocking ? 1 : 0) - this.rockAmount) * (1 - Math.exp(-dt * 2.5))
    this.rock += dt
    if (this.life !== 'ticking' || this.reducedMotion) return
    if (this.clock - this.lastTick >= 1) {
      this.lastTick += 1
      this.tiltZ.velocity += (Math.floor(this.lastTick) % 2 ? 1 : -1) * 0.42
      this.squish.velocity += 0.16
    }
  }

  private pose() {
    const s = this.squish.value
    const shake = Math.sqrt(this.rattle) * Math.min(1, (1 - this.rattle) * 12)
    const hop = shake * 0.035 * Math.abs(Math.sin(this.clock * 38)) + this.height.value
    const sway = this.rockAmount * 0.03

    this.tomato.scale.set(1 + s * 0.55, 1 - s, 1 + s * 0.55)
    this.tomato.position.y = BASE_Y + hop
    this.tomato.rotation.set(
      this.tiltX.value + sway * 0.7 * Math.sin(this.rock * 1.1 + 1),
      shake * 0.05 * Math.sin(this.clock * 61),
      this.tiltZ.value + sway * Math.sin(this.rock * 1.5) + shake * 0.05 * Math.sin(this.clock * 76),
    )
    this.body.rotation.y = RESTING_TURN + this.turn.value + sway * 1.6 * Math.sin(this.rock * 0.75)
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
      const material = object.material as THREE.Material & { map?: THREE.Texture | null
        bumpMap?: THREE.Texture | null
      }
      material.map?.dispose()
      material.bumpMap?.dispose()
      material.dispose()
    })
    this.environment.dispose()
    this.renderer.dispose()
  }
}
