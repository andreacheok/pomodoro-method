import * as THREE from 'three'
import { BASE_Y } from './tomatoShape'

/**
 * The shadow of a tomato sitting on a pale desk: nearly black in the thin gap
 * where it touches, then a wide soft shadow falling away from the lamp. Each
 * pixel asks how much of the lamp the tomato is blocking.
 */
export function createGroundShadow() {
  const geometry = new THREE.PlaneGeometry(9, 9)
  geometry.rotateX(-Math.PI / 2)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uCenter: { value: new THREE.Vector3() },
      uRadii: { value: new THREE.Vector3(1, -BASE_Y, 1) },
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
      uniform vec3 uBounce;

      float blocked(vec3 dir) {
        // Distance from the tomato's centre to this light ray, in tomato radii.
        vec3 o = (vWorld - uCenter) / uRadii;
        vec3 d = normalize(dir / uRadii);
        float t = max(-dot(o, d), 0.0);
        float miss = length(o + d * t);
        return 1.0 - smoothstep(0.8, 1.12, miss);
      }

      void main() {
        vec3 lamp = normalize(vec3(-0.62, 1.0, -0.34));
        vec3 side = normalize(cross(lamp, vec3(0.0, 0.0, 1.0)));
        vec3 up = cross(side, lamp);
        float shade = 0.0;
        for (int i = 0; i < 40; i++) {
          float f = (float(i) + 0.5) / 40.0;
          float a = float(i) * 2.39996;
          vec2 disk = sqrt(f) * vec2(cos(a), sin(a)) * 0.55;
          shade += blocked(lamp + side * disk.x + up * disk.y);
        }
        shade /= 40.0;

        float r = length((vWorld.xz - uCenter.xz) / uRadii.xz);
        // The foot is about 0.55 wide. Three layers: the gap, the overhang, the room.
        float gap = exp(-max(r - 0.55, 0.0) * 16.0);
        float contact = exp(-max(r - 0.55, 0.0) * 2.7);
        float ambient = exp(-max(r - 0.5, 0.0) * 1.9);

        float alpha = 1.0 - (1.0 - shade * 0.3) * (1.0 - gap * 0.5)
          * (1.0 - contact * 0.56) * (1.0 - ambient * 0.13);
        // Fade to nothing before the edge of the canvas, so it never looks cut off.
        vec2 edge = 1.0 - smoothstep(vec2(0.45), vec2(1.0), abs(vClip.xy / vClip.w));
        alpha *= edge.x * edge.y;
        // The metal throws a little of its own colour back onto the table.
        vec3 tint = mix(vec3(0.045, 0.041, 0.037), uBounce, contact * 0.5);
        // A pinch of noise stops the long fade from showing as rings.
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(tint, max(alpha + (noise - 0.5) / 128.0 * step(0.002, alpha), 0.0));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = BASE_Y
  mesh.renderOrder = -1
  return { mesh, material }
}
