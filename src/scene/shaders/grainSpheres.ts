import * as THREE from 'three';

/**
 * Risograph grain shading: light decides how many grains of ink land on the paper.
 * Two inks per body; the grain is in screen space, like a print.
 */
const vertexShader = /* glsl */ `
  attribute vec3 aInk;
  attribute vec3 aInk2;
  attribute float aDensity;
  varying vec3 vN, vV, vInk, vInk2;
  varying float vDensity;
  void main() {
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vV = normalize(-mv.xyz);
    vInk = aInk;
    vInk2 = aInk2;
    vDensity = aDensity;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uGround;
  uniform float uCell;
  varying vec3 vN, vV, vInk, vInk2;
  varying float vDensity;
  float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 L = normalize(vec3(-0.55, 0.65, 0.55));
    vec3 N = normalize(vN);
    float diffuse = max(dot(N, L), 0.0);
    float rim = pow(1.0 - max(dot(N, normalize(vV)), 0.0), 2.5);
    float light = clamp(diffuse * 0.95 + rim * 0.45, 0.0, 1.0) * vDensity;
    vec2 cell = floor(gl_FragCoord.xy / uCell);
    vec3 col = uGround;
    if (light * 0.75 + 0.06 > grain(cell + 17.3)) col = vInk2;
    if (light > grain(cell) * 1.05) col = vInk;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export type GrainSpheres = THREE.InstancedMesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

export function createGrainSpheres(capacity: number, ground: THREE.Color, detail: [number, number] = [48, 36]): GrainSpheres {
  const geo = new THREE.SphereGeometry(1, detail[0], detail[1]);
  geo.setAttribute('aInk', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
  geo.setAttribute('aInk2', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
  geo.setAttribute('aDensity', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uGround: { value: ground.clone() }, uCell: { value: 1.5 } },
  });
  const mesh = new THREE.InstancedMesh(geo, material, capacity);
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

/** Sets the inks of one body. */
export function setInks(mesh: GrainSpheres, i: number, ink: THREE.Color, ink2: THREE.Color, density: number) {
  const g = mesh.geometry;
  (g.getAttribute('aInk') as THREE.InstancedBufferAttribute).setXYZ(i, ink.r, ink.g, ink.b);
  (g.getAttribute('aInk2') as THREE.InstancedBufferAttribute).setXYZ(i, ink2.r, ink2.g, ink2.b);
  (g.getAttribute('aDensity') as THREE.InstancedBufferAttribute).setX(i, density);
}

export function flagInks(mesh: GrainSpheres) {
  for (const name of ['aInk', 'aInk2', 'aDensity']) (mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute).needsUpdate = true;
}
