// Throwaway prototype helper: an instanced star field where each star can stretch into a streak.
import * as THREE from 'three';

const vert = /* glsl */ `
  attribute vec2 corner;            // base quad: x -1 tail .. 1 head, y -1..1 across
  attribute vec3 aPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  uniform float uWarp, uStretch, uTime, uPx, uTwinkle, uSizeScale;
  uniform vec3 uDir;
  uniform vec2 uRes, uOffsetPx;
  varying vec2 vCorner;
  varying vec3 vColor;
  varying float vStreak, vAlpha, vEnergy, vLen;
  void main() {
    vec3 head = aPos;
    vec3 tail = aPos - uDir * uStretch * uWarp * (0.35 + aSeed);
    vec4 ch = projectionMatrix * viewMatrix * vec4(head, 1.0);
    vec4 ct = projectionMatrix * viewMatrix * vec4(tail, 1.0);
    if (ct.w < 0.05) ct = ch;                         // tail behind the camera: no streak
    vec2 sh = ch.xy / ch.w, st = ct.xy / ct.w;
    vec2 dpx = (sh - st) * uRes * 0.5;
    float len = length(dpx);
    vec2 axis = len > 0.001 ? dpx / len : vec2(1.0, 0.0);
    vec2 perp = vec2(-axis.y, axis.x);
    float size = clamp(aSize * uSizeScale * uPx * 260.0 / max(ch.w, 0.1), 0.9 * uPx, 46.0 * uPx);
    vec2 along = mix(st, sh, corner.x * 0.5 + 0.5);
    vec2 offPx = axis * corner.x * size * 0.5 + perp * corner.y * size * 0.5 + uOffsetPx * uPx;
    vec2 ndc = along + offPx / (uRes * 0.5);
    gl_Position = vec4(ndc * ch.w, ch.z, ch.w);
    vCorner = corner;
    vLen = len + size;
    vStreak = clamp(len / size - 0.5, 0.0, 1.0);
    vEnergy = mix(1.0, clamp(size * 7.0 / max(len, 0.001), 0.12, 1.0), vStreak); // long streaks spread their light
    vColor = aColor;
    float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (0.7 + aSeed * 1.9) + aSeed * 61.0));
    vAlpha = tw * (ch.w < 0.0 ? 0.0 : 1.0);
  }
`;

const frag = /* glsl */ `
  uniform float uOpacity, uDash;
  varying vec2 vCorner;
  varying vec3 vColor;
  varying float vStreak, vAlpha, vEnergy, vLen;
  void main() {
    float round_ = 1.0 - smoothstep(0.45, 1.0, length(vCorner));
    float across = 1.0 - smoothstep(0.35, 1.0, abs(vCorner.y));
    float fadeTail = smoothstep(-1.0, 0.8, vCorner.x);
    float a = mix(round_, across * fadeTail, vStreak) * vAlpha * vEnergy * uOpacity;
    float dash = step(0.42, fract((vCorner.x * 0.5 + 0.5) * vLen / 22.0));
    a *= mix(1.0, dash, uDash * vStreak);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
    #include <colorspace_fragment>
  }
`;

/** stars: [{ pos: [x,y,z], color: THREE.Color, size, seed }] */
export function streakField(stars, { additive = true, twinkle = 0.25, sizeScale = 1 } = {}) {
  const base = new THREE.InstancedBufferGeometry();
  base.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], 2));
  base.setAttribute('position', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3));
  const n = stars.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), seed = new Float32Array(n);
  stars.forEach((s, i) => {
    pos.set(s.pos, i * 3);
    col.set([s.color.r, s.color.g, s.color.b], i * 3);
    size[i] = s.size;
    seed[i] = s.seed;
  });
  base.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
  base.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
  base.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  base.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  base.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    premultipliedAlpha: true,
    uniforms: {
      uWarp: { value: 0 }, uStretch: { value: 40 }, uTime: { value: 0 }, uPx: { value: 1 },
      uTwinkle: { value: twinkle }, uSizeScale: { value: sizeScale }, uOpacity: { value: 1 }, uDash: { value: 0 },
      uDir: { value: new THREE.Vector3(0, 0, -1) }, uRes: { value: new THREE.Vector2(1, 1) },
      uOffsetPx: { value: new THREE.Vector2(0, 0) },
    },
  });
  const mesh = new THREE.Mesh(base, mat);
  mesh.frustumCulled = false;
  mesh.userData.positions = pos;
  return mesh;
}

export function syncField(mesh, renderer, time) {
  const u = mesh.material.uniforms;
  u.uTime.value = time;
  u.uPx.value = renderer.getPixelRatio();
  renderer.getDrawingBufferSize(u.uRes.value);
}

/** Children spread on a cone around the growth direction. Deterministic for a seed. */
export function conePositions(parent, dir, n, seed, dist = 16, halfAngle = 1.05) {
  const d = dir.clone().normalize();
  const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(d, a).normalize();
  const w = new THREE.Vector3().crossVectors(d, u).normalize();
  const twist = ((seed % 1000) / 1000) * Math.PI * 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const th = twist + (i / n) * Math.PI * 2;
    const wob = 0.82 + 0.36 * (((seed >> (i * 3)) & 7) / 7);
    const ring = u.clone().multiplyScalar(Math.cos(th)).add(w.clone().multiplyScalar(Math.sin(th)));
    const v = d.clone().multiplyScalar(Math.cos(halfAngle)).add(ring.multiplyScalar(Math.sin(halfAngle)));
    out.push(parent.clone().add(v.multiplyScalar(dist * wob)));
  }
  return out;
}
