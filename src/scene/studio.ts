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

  // Room: a pale studio with strips of light around the walls and floor.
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
        float strip(float at, float angle, float width) {
          float d = atan(sin(angle - at), cos(angle - at)) / width;
          return exp(-d * d);
        }
        void main() {
          vec3 dir = normalize(vDir);
          float angle = atan(dir.x, dir.z); // 0 is towards the viewer
          // The white desk below glows back up; the room above is a touch dimmer.
          float light = mix(0.86, 0.66, smoothstep(-0.25, 0.35, dir.y));
          // Upright bands of light and dark all the way round. Curved steel
          // mirrors these as the soft stripes you see on real pans.
          float bands = 0.42 * strip(-0.8, angle, 0.42)
            + 0.34 * strip(0.42, angle, 0.22)
            + 0.3 * strip(1.35, angle, 0.28)
            - 0.17 * strip(-0.15, angle, 0.3)
            - 0.2 * strip(0.88, angle, 0.28)
            - 0.12 * strip(-1.7, angle, 0.4)
            - 0.18 * strip(3.14, angle, 0.8);
          light += bands * (1.0 - smoothstep(0.5, 0.92, dir.y));
          gl_FragColor = vec4(vec3(max(light, 0.04)), 1.0);
        }`,
    }),
  )

  const panel = (
    position: [number, number, number],
    width: number,
    height: number,
    intensity: number,
  ) => {
    const mesh = add(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color().setScalar(intensity),
        side: THREE.DoubleSide,
      }),
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
  }

  panel([-8, 7, 2], 5, 5, 3.6) // the lamp: a soft window, top left
  panel([-1, 9, -6], 6, 2, 1.3) // light along the far edge
  panel([8, 7, 2], 2, 6, 1.4) // a little fill on the right
  panel([1.5, 11, 3], 5, 5, 0.4) // dark card overhead, for contrast

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(studio, 0.015)
  pmrem.dispose()
  geometries.forEach((g) => g.dispose())
  materials.forEach((m) => m.dispose())
  return target
}
