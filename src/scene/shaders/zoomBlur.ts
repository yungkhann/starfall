import * as THREE from 'three';

/** A radial zoom blur toward one point, drawn from a render target. Only used during a warp. */
export class ZoomBlur {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
    this.material = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: this.target.texture }, uCentre: { value: new THREE.Vector2(0.5, 0.5) }, uAmount: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 uCentre;
        uniform float uAmount;
        varying vec2 vUv;
        void main() {
          vec2 d = vUv - uCentre;
          vec3 acc = vec3(0.0);
          float total = 0.0;
          for (int i = 0; i < 18; i++) {
            float k = float(i) / 17.0;
            float w = 1.0 - k * 0.6;
            acc += texture2D(tScene, vUv - d * k * uAmount * 0.55).rgb * w;
            total += w;
          }
          // keep the ink black: the averaged streaks would otherwise lift into a grey haze
          vec3 col = pow(acc / total, vec3(1.0 + 0.7 * uAmount));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
  }

  setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }

  /** Renders the scene through the blur. centre is in 0..1 screen space. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, centre: THREE.Vector2, amount: number) {
    this.material.uniforms.uCentre.value.copy(centre);
    this.material.uniforms.uAmount.value = amount;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
