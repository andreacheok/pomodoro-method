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
const CAMERA_FOV = 43.7
const CAMERA_DISTANCE = 5.5
/** The tomato is turned so its arrow points off to one side. */
const RESTING_TURN = THREE.MathUtils.degToRad(-24)
/** The canvas is this many times wider than the tomato, to fit the shadow. */
export const CANVAS_SCALE = 2.1

/** The two metals to choose from. Print is the dial numbers and arrow. */
export const FINISHES = {
  steel: { body: 0xd2d0cd, leaves: 0xd2d0cd, print: 0x34312e, bounce: [0.1, 0.1, 0.1] },
  red: { body: 0x9a4e47, leaves: 0xd2d0cd, print: 0xf4f1ec, bounce: [0.2, 0.05, 0.04] },
} as const
export type Finish = keyof typeof FINISHES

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
  private camera: THREE.PerspectiveCamera
  private tomato = new THREE.Group()
  private body = new THREE.Group()
  private dial = new THREE.Group()
  private leaves = new THREE.Group()
  private shadow = createGroundShadow()
  private environment: THREE.WebGLRenderTarget
  private raycaster = new THREE.Raycaster()
  private solid: THREE.Object3D[] = []

  private squish = new Spring(420, 41) // settles without any bounce
  private minutes = 0
  private targetMinutes = 0
  private dragging = false
  private dirty = true
  private frame = 0
  private last = 0

  constructor(canvas: HTMLCanvasElement, finish: Finish) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setClearAlpha(0)
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 30)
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
        roughness: 0.5,
        roughnessMap: grain,
        bumpMap: grain,
        bumpScale: 0.05,
        // Brushed lines smear reflections across themselves, into upright bands.
        anisotropy: 0.5,
        anisotropyRotation: Math.PI / 2,
        vertexColors: true,
      })
    const bodyMetal = metal(colors.body)
    const leafMetal = metal(colors.leaves)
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
      new THREE.MeshStandardMaterial({ color: 0x2b2927, roughness: 0.9 }),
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
    body.rotation.y = RESTING_TURN
    this.tomato.add(body)
    // The lamp itself, high on the left. The studio panels do the rest.
    const lamp = new THREE.DirectionalLight(0xfffaf2, 0.6)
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

  /** Gives very slightly under a finger, then settles. */
  press() {
    this.squish.target = 0.018
  }

  release() {
    this.squish.target = 0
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
    const steps = 4
    for (let i = 0; i < steps; i++) this.squish.step(dt / steps)

    const gap = this.targetMinutes - this.minutes
    const speed = this.reducedMotion ? 1000 : this.dragging ? 45 : 7
    const nextMinutes = this.minutes + gap * (1 - Math.exp(-dt * speed))
    // Creeping dial: only redraw once it has moved enough to see.
    const dialMoved = Math.abs(gap) > 0.004
    if (dialMoved) this.minutes = nextMinutes

    const moving = dialMoved || !this.squish.resting
    if (moving) this.dirty = true
    if (!this.dirty) return
    this.dirty = moving
    this.pose()
    this.renderer.render(this.scene, this.camera)
  }

  private pose() {
    const s = this.squish.value
    const spread = 1 + s * 0.55
    this.tomato.scale.set(spread, 1 - s, spread)
    this.dial.rotation.y = this.minutes * RADIANS_PER_MINUTE

    const { uCenter, uRadii } = this.shadow.material.uniforms
    const centre = -BASE_Y * (1 - s)
    uCenter.value.set(0, BASE_Y + centre, 0)
    uRadii.value.set(spread, centre, spread)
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
