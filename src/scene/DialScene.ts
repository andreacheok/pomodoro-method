import * as THREE from 'three'
import { createBandGeometry, createBandTexture } from './dialShape'

/*
 * The tomato itself is a photo (src/assets/tomato.webp). Only the numbers are
 * live, drawn over it so the dial can turn. This camera has to match the one
 * in photo/tomato.py, or the numbers slide off the metal.
 */
const CAMERA_ELEVATION = THREE.MathUtils.degToRad(34)
const CAMERA_DISTANCE = 9
const CAMERA_FOV = 27.54
const TOMATO_TURN = THREE.MathUtils.degToRad(-24)
/** The photo is this many times wider than the tomato, to fit the shadow. */
export const PHOTO_SCALE = 2.1

const RADIANS_PER_MINUTE = (Math.PI * 2) / 60

/** The turning numbers on the front of the tomato. React tells it the time. */
export class DialScene {
  reducedMotion = false

  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 30)
  private dial: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private minutes = 0
  private targetMinutes = 0
  private dragging = false
  private dirty = true
  private frame = 0
  private last = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setClearAlpha(0)
    this.camera.position.set(
      0,
      Math.sin(CAMERA_ELEVATION) * CAMERA_DISTANCE,
      Math.cos(CAMERA_ELEVATION) * CAMERA_DISTANCE,
    )
    this.camera.lookAt(0, -0.12, 0)

    // Ink lets a little of the metal's light through, so it looks printed on.
    const ink = new THREE.MeshBasicMaterial({
      color: 0x161514,
      map: createBandTexture(this.renderer.capabilities.getMaxAnisotropy()),
      transparent: true,
      opacity: 0.9,
    })
    this.dial = new THREE.Mesh(createBandGeometry(), ink)
    this.scene.add(this.dial)
    this.frame = requestAnimationFrame(this.loop)
  }

  setSize(cssPixels: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(cssPixels, cssPixels, false)
    this.dirty = true
  }

  setMinutes(minutes: number) {
    this.targetMinutes = minutes
  }

  setDragging(dragging: boolean) {
    this.dragging = dragging
  }

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop)
    const dt = Math.min((now - this.last) / 1000, 1 / 20)
    this.last = now

    const gap = this.targetMinutes - this.minutes
    // Creeping dial: only redraw once it has moved enough to see.
    if (Math.abs(gap) > 0.004) {
      const speed = this.reducedMotion ? 1000 : this.dragging ? 45 : 7
      this.minutes += gap * (1 - Math.exp(-dt * speed))
      this.dirty = true
    }
    if (!this.dirty) return
    this.dirty = false
    this.dial.rotation.y = TOMATO_TURN + this.minutes * RADIANS_PER_MINUTE
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.dial.geometry.dispose()
    this.dial.material.map?.dispose()
    this.dial.material.dispose()
    this.renderer.dispose()
  }
}
