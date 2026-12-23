import * as THREE from 'three';

/**
 * Zeichnet die Szene in niedriger Auflösung, zieht Umrisse und Kantenlichter nach und lässt den
 * Browser hart hochskalieren. Kostet auf dem Handy wenig und ergibt gleichmäßige Pixel.
 */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private rt: THREE.WebGLRenderTarget;
  private bloomA: THREE.WebGLRenderTarget;
  private bloomB: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private comp: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  w = 2; h = 2;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.info.autoReset = true;
    const mk = (count: number, depth: boolean) => {
      const t = new THREE.WebGLRenderTarget(2, 2, { count, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: count > 1 ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: depth });
      if (depth) t.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
      return t;
    };
    this.rt = mk(2, true);
    this.bloomA = mk(1, false); this.bloomB = mk(1, false);
    for (const b of [this.bloomA, this.bloomB]) b.texture.minFilter = b.texture.magFilter = THREE.LinearFilter;
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.blur = new THREE.ShaderMaterial({
      vertexShader: vs, depthTest: false, depthWrite: false,
      uniforms: { tA: { value: null }, tI: { value: null }, uDir: { value: new THREE.Vector2() }, uFirst: { value: 1 } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D tA, tI; uniform vec2 uDir; uniform float uFirst;
vec3 g(vec2 p){ vec3 c = texture2D(tA, p).rgb; if (uFirst > .5) { float e = texture2D(tI, p).a; float l = max(c.r, max(c.g, c.b)); c = c * max(e, smoothstep(1.15, 1.9, l)); c = min(c, vec3(2.)); } return c; }
void main(){ vec3 s = g(vUv) * .28; s += (g(vUv + uDir) + g(vUv - uDir)) * .22; s += (g(vUv + uDir*2.1) + g(vUv - uDir*2.1)) * .1; s += (g(vUv + uDir*3.3) + g(vUv - uDir*3.3)) * .04; gl_FragColor = vec4(s, 1.); }`,
    });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: vs, depthTest: false, depthWrite: false,
      uniforms: {
        tC: { value: null }, tI: { value: null }, tD: { value: null }, tB: { value: null }, px: { value: new THREE.Vector2() },
        uNear: { value: 1 }, uFar: { value: 100 }, uLine: { value: new THREE.Color(0x0b1416) }, uMask: { value: 0 }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) },
      },
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC, tI, tD, tB; uniform vec2 px; uniform float uNear, uFar, uMask, uSat; uniform vec3 uLine, uTint;
float dep(vec2 p){ float z = texture2D(tD, p).r; return uNear * uFar / (uFar - z * (uFar - uNear)); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c)); }
void main(){
  vec3 c = texture2D(tC, vUv).rgb; vec4 inf = texture2D(tI, vUv);
  float d = dep(vUv); vec3 n = inf.rgb * 2. - 1.;
  float far = 0., conv = 0.;
  vec2 o[4]; o[0] = vec2(px.x, 0.); o[1] = vec2(-px.x, 0.); o[2] = vec2(0., px.y); o[3] = vec2(0., -px.y);
  for (int i = 0; i < 4; i++) {
    float e = dep(vUv + o[i]); vec4 q = texture2D(tI, vUv + o[i]);
    far = max(far, d - e);
    float same = 1. - smoothstep(.08, .16, abs(e - d));
    vec3 m = q.rgb * 2. - 1.;
    float dn = 1. - dot(n, m);
    // Kante zählt einmal: auf der Seite, die stärker nach oben schaut.
    conv = max(conv, same * smoothstep(.25, .5, dn) * step(m.y + m.x * .3, n.y + n.x * .3));
  }
  // Umriss liegt außen um das nähere Objekt.
  float line = smoothstep(.22, .34, far) * step(d, uFar * .9);
  c = mix(c, c * 1.28 + .025, conv * (1. - line) * (1. - inf.a));
  c = mix(c, uLine, line * .9);
  c += texture2D(tB, vUv).rgb * .75;
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uSat) * uTint;
  c = c / (1. + max(vec3(0.), c - .82) * .7);
  c = srgb(c);
  float b = mod(floor(gl_FragCoord.x) + 2. * mod(floor(gl_FragCoord.y), 2.) , 4.) / 4. - .375;
  c = floor(c * 40. + .5 + b * .55) / 40.;
  // Freistellen für Icons: Objekt plus ein Pixel Umriss.
  float on = step(.01, inf.r + inf.g + inf.b), near = 0.;
  if (uMask > .5) { for (int i = 0; i < 4; i++) { vec3 q = texture2D(tI, vUv + o[i]).rgb; near = max(near, step(.01, q.r + q.g + q.b)); } if (on < .5) c = srgb(uLine); }
  gl_FragColor = vec4(c, uMask > .5 ? max(on, near) : 1.);
}`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
  }

  get grade() { return this.comp.uniforms as { uSat: { value: number }; uTint: { value: THREE.Color } }; }

  /** cssW/cssH: Größe auf dem Bildschirm. Ein Spielpixel entspricht immer ganzen Gerätepixeln. */
  resize(cssW: number, cssH: number) {
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(1, Math.round((cssW > 700 ? 1.8 : 1.34) * dpr));
    this.setSize(Math.ceil((cssW * dpr) / k), Math.ceil((cssH * dpr) / k));
    this.canvas.style.width = `${(this.w * k) / dpr}px`;
    this.canvas.style.height = `${(this.h * k) / dpr}px`;
  }

  private setSize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.rt.setSize(w, h);
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
    this.bloomA.setSize(bw, bh); this.bloomB.setSize(bw, bh);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget | null = null) {
    const r = this.renderer;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    const [tc, ti] = this.rt.textures;
    const bu = this.blur.uniforms;
    this.quad.material = this.blur;
    bu.uFirst.value = 1; bu.tA.value = tc; bu.tI.value = ti; bu.uDir.value.set(1.3 / this.bloomA.width, 0);
    r.setRenderTarget(this.bloomA); r.render(this.qs, this.qc);
    bu.uFirst.value = 0; bu.tA.value = this.bloomA.texture; bu.uDir.value.set(0, 1.3 / this.bloomA.height);
    r.setRenderTarget(this.bloomB); r.render(this.qs, this.qc);
    const cu = this.comp.uniforms;
    this.quad.material = this.comp;
    cu.tC.value = tc; cu.tI.value = ti; cu.tD.value = this.rt.depthTexture; cu.tB.value = this.bloomB.texture;
    cu.px.value.set(1 / this.w, 1 / this.h); cu.uNear.value = cam.near; cu.uFar.value = cam.far;
    r.setRenderTarget(target); r.render(this.qs, this.qc);
    r.setRenderTarget(null);
  }

  /** Einzelbild (Teile-Icons, Pilotenbilder) als PNG-URL. Der leere Hintergrund bleibt durchsichtig. */
  snapshot(scene: THREE.Scene, cam: THREE.PerspectiveCamera, size: number): string {
    const [ow, oh] = [this.w, this.h];
    this.setSize(size, size);
    const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
    this.comp.uniforms.uMask.value = 1; this.render(scene, cam, t); this.comp.uniforms.uMask.value = 0;
    const buf = new Uint8Array(size * size * 4);
    this.renderer.readRenderTargetPixels(t, 0, 0, size, size, buf);
    t.dispose();
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d')!; const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(img, 0, 0);
    this.setSize(ow, oh);
    return c.toDataURL();
  }
}
