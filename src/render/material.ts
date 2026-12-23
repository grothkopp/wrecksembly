import * as THREE from 'three';

/**
 * Ein Material für alles Feste: harte Schattierungsstufen, dazu Rost und Schrammen aus einem
 * Würfelraster im Objektraum. So sehen auch bewegte Teile wie bemalte Pixel aus.
 * Zweites Renderziel: Normale (rgb) und Leuchten (a) für Umrisse und Glühen.
 */
const ramp = (() => {
  const d = new Uint8Array([88, 88, 150, 205, 255, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();

export interface SolidOpts { map?: THREE.Texture; wear?: number; side?: THREE.Side; tint?: number }

export function solid(o: SolidOpts = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: !o.map, map: o.map ?? null, gradientMap: ramp, side: o.side ?? THREE.FrontSide, color: o.tint ?? 0xffffff });
  const u = { uWear: { value: o.wear ?? 1 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow; vObj = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
layout(location = 1) out highp vec4 gInfo;
varying float vGlow; varying vec3 vObj;
uniform float uWear; uniform float uFlash; uniform vec3 uFlashColor;
float h31(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 q = floor(vObj * 15.0 + 0.01);
  float n = h31(q), big = h31(floor(vObj * 4.0) + 7.0);
  float w = uWear * (1.0 - step(0.01, vGlow));
  diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.13 * w;
  float rust = step(0.86, big) * step(0.45, n) * w;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.13, 0.05), rust * 0.45);
}`)
      .replace('#include <opaque_fragment>', `
outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.6, clamp(vGlow, 0.0, 1.0));
outgoingLight = mix(outgoingLight, uFlashColor * 1.3, uFlash);
gInfo = vec4(normalize(normal) * 0.5 + 0.5, clamp(vGlow + uFlash * 0.5, 0.0, 1.0));
#include <opaque_fragment>`);
  };
  return m;
}

/** Durchscheinende Effekte. Schreiben mit Alpha 0 ins zweite Ziel, lassen Umrisse also stehen. */
export function fxMat(color: number, opacity = 1, additive = true, map?: THREE.Texture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, map: map ?? null,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
  });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nlayout(location = 1) out highp vec4 gInfo;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngInfo = vec4(0.0);');
  };
  return m;
}
