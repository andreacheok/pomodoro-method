import * as THREE from 'three'

/**
 * Metal only looks like metal when it has something to reflect. This is a small
 * photo studio of glowing panels and dark gaps that the tomato mirrors. It is
 * never drawn on the page itself.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene()
  const materials: THREE.Material[] = []
  const geometries: THREE.BufferGeometry[] = []

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material)
    geometries.push(geometry)
    materials.push(material)
    studio.add(mesh)
    return mesh
  }

  // Room: pale overhead, darker towards the horizon, bright white floor.
  add(
    new THREE.SphereGeometry(20, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = normalize(vDir).y;
          float sky = mix(0.16, 0.6, smoothstep(0.0, 1.0, y));
          float ground = mix(0.16, 0.62, smoothstep(0.05, 0.9, -y));
          gl_FragColor = vec4(vec3(y > 0.0 ? sky : ground), 1.0);
        }`,
    }),
  )

  const panel = (
    position: [number, number, number],
    width: number,
    height: number,
    intensity: number,
    color = 0xffffff,
  ) => {
    const mesh = add(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      }),
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
  }

  panel([-7, 8, 1], 9, 8, 5.5) // big soft window, top left like the card shadows
  panel([9, 3.5, 3], 3.5, 8, 2.6) // softer fill on the right
  panel([-9, 1.5, 6], 2, 7, 1.8) // edge light on the left
  panel([1, 7, -9], 10, 3, 4.5) // rim light from behind
  panel([-1, 2.5, 11], 9, 4, 1.7, 0xfff4ec) // low warm glow on the dial

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(studio, 0.015)
  pmrem.dispose()
  geometries.forEach((g) => g.dispose())
  materials.forEach((m) => m.dispose())
  return target
}
