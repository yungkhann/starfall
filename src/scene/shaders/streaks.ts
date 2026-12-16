import * as THREE from 'three';

/**
 * An instanced star field. At rest each star is a soft round grain; as uWarp rises each one
 * stretches into a screen-space streak along uDir, its light spread over the length.
 */
const vertexShader = /* glsl */ `
  attribute vec2 corner;
  attribute vec3 aPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  uniform float uWarp, uStretch, uTime, uPx, uTwinkle;
  uniform vec3 uDir;
  uniform vec2 uRes;
  varying vec2 vCorner;
  varying vec3 vColor;
  varying float vStreak, vAlpha;
  void main() {
    vec3 tail = aPos - uDir * uStretch * uWarp * (0.35 + aSeed);
    vec4 ch = projectionMatrix * viewMatrix * vec4(aPos, 1.0);
    vec4 ct = projectionMatrix * viewMatrix * vec4(tail, 1.0);
    if (ct.w < 0.05) ct = ch;
    vec2 sh = ch.xy / ch.w, st = ct.xy / ct.w;
    vec2 dpx = (sh - st) * uRes * 0.5;
    float len = length(dpx);
    vec2 axis = len > 0.001 ? dpx / len : vec2(1.0, 0.0);
    vec2 perp = vec2(-axis.y, axis.x);
    float size = clamp(aSize * uPx * 260.0 / max(ch.w, 0.1), 0.9 * uPx, 40.0 * uPx);
    vec2 along = mix(st, sh, corner.x * 0.5 + 0.5);
    vec2 offPx = axis * corner.x * size * 0.5 + perp * corner.y * size * 0.5;
    gl_Position = vec4((along + offPx / (uRes * 0.5)) * ch.w, ch.z, ch.w);
    vCorner = corner;
    vStreak = clamp(len / size - 0.5, 0.0, 1.0);
    float energy = mix(1.0, clamp(size * 7.0 / max(len, 0.001), 0.12, 1.0), vStreak);
    float twinkle = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (0.7 + aSeed * 1.9) + aSeed * 61.0));
    vColor = aColor;
    vAlpha = twinkle * energy * step(0.0, ch.w);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vCorner;
  varying vec3 vColor;
  varying float vStreak, vAlpha;
  void main() {
    float round_ = 1.0 - smoothstep(0.45, 1.0, length(vCorner));
    float across = 1.0 - smoothstep(0.35, 1.0, abs(vCorner.y));
    float tailFade = smoothstep(-1.0, 0.8, vCorner.x);
    float a = mix(round_, across * tailFade, vStreak) * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
    #include <colorspace_fragment>
  }
`;

export type FieldStar = { pos: [number, number, number]; color: THREE.Color; size: number; seed: number };

export type StreakField = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

export function createStreakField(stars: FieldStar[], { twinkle = 0.3, stretch = 90 } = {}): StreakField {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], 2));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3));
  const n = stars.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), seed = new Float32Array(n);
  stars.forEach((s, i) => {
    pos.set(s.pos, i * 3);
    col.set([s.color.r, s.color.g, s.color.b], i * 3);
    size[i] = s.size;
    seed[i] = s.seed;
  });
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = n;
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    uniforms: {
      uWarp: { value: 0 }, uStretch: { value: stretch }, uTime: { value: 0 }, uPx: { value: 1 }, uTwinkle: { value: twinkle },
      uOpacity: { value: 1 }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uRes: { value: new THREE.Vector2(1, 1) },
    },
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return mesh;
}
