import * as THREE from 'three'
import { BASE_Y } from './tomatoShape'

/**
 * A drop shadow that behaves like one from a large lamp: tight and dark where
 * the tomato touches the table, soft and faint further away. Each pixel asks
 * how much of the lamp the tomato is blocking.
 */
export function createGroundShadow() {
  const geometry = new THREE.PlaneGeometry(6, 6)
  geometry.rotateX(-Math.PI / 2)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uCenter: { value: new THREE.Vector3() },
      uRadii: { value: new THREE.Vector3(1, -BASE_Y, 1) },
      uLift: { value: 0 },
      uBounce: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying vec4 vClip;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      varying vec4 vClip;
      uniform vec3 uCenter;
      uniform vec3 uRadii;
      uniform float uLift;
      uniform vec3 uBounce;

      float blocked(vec3 dir) {
        // Distance from the tomato's centre to this light ray, in tomato radii.
        vec3 o = (vWorld - uCenter) / uRadii;
        vec3 d = normalize(dir / uRadii);
        float t = max(-dot(o, d), 0.0);
        float miss = length(o + d * t);
        return 1.0 - smoothstep(0.88, 1.08, miss);
      }

      void main() {
        vec3 lamp = normalize(vec3(-0.42, 1.0, -0.3));
        vec3 side = normalize(cross(lamp, vec3(0.0, 0.0, 1.0)));
        vec3 up = cross(side, lamp);
        float shade = 0.0;
        for (int i = 0; i < 40; i++) {
          float f = (float(i) + 0.5) / 40.0;
          float a = float(i) * 2.39996;
          vec2 disk = sqrt(f) * vec2(cos(a), sin(a)) * 0.42;
          shade += blocked(lamp + side * disk.x + up * disk.y);
        }
        shade /= 40.0;

        float r = length((vWorld.xz - uCenter.xz) / uRadii.xz);
        float contact = exp(-max(r - 0.6, 0.0) * 5.5) * exp(-uLift * 9.0);
        float ambient = exp(-max(r - 0.5, 0.0) * 4.2) * 0.24;

        float alpha = 1.0 - (1.0 - shade * 0.36) * (1.0 - contact * 0.6) * (1.0 - ambient);
        // Fade to nothing before the edge of the canvas, so it never looks cut off.
        vec2 edge = 1.0 - smoothstep(vec2(0.55), vec2(1.0), abs(vClip.xy / vClip.w));
        alpha *= edge.x * edge.y;
        // The metal throws a little of its own colour back onto the table.
        vec3 tint = mix(vec3(0.05), uBounce, contact * 0.7 + ambient);
        gl_FragColor = vec4(tint, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = BASE_Y
  mesh.renderOrder = -1
  return { mesh, material }
}
