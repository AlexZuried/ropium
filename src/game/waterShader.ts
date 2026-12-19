import * as THREE from 'three';

export interface RealisticWaterUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uWaveScale: { value: number };
  uWaveStrength: { value: number };
  uSpecularPower: { value: number };
}

export interface RealisticWaterOptions {
  deepColor?: number;
  shallowColor?: number;
  waveScale?: number;
  waveStrength?: number;
  specularPower?: number;
  transparent?: boolean;
  opacity?: number;
}

const WATER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPosition = viewMatrix * worldPos;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uWaveScale;
  uniform float uWaveStrength;
  uniform float uSpecularPower;

  varying vec3 vWorldPos;
  varying float vFogDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Multi-directional animated ocean/river wave height (4 octaves)
  float waveHeight(vec2 p, float t) {
    float h = 0.0;
    vec2 p1 = p * 0.042 * uWaveScale + vec2(t * 0.34, t * 0.18);
    vec2 p2 = p * 0.088 * uWaveScale + vec2(-t * 0.42, t * 0.28);
    vec2 p3 = p * 0.21 * uWaveScale + vec2(t * 0.62, -t * 0.38);
    vec2 p4 = p * 0.48 * uWaveScale + vec2(-t * 0.78, -t * 0.52);

    h += sin(p1.x * 1.4 + p1.y * 0.9) * 0.35;
    h += vnoise(p1) * 0.36;
    h += vnoise(p2) * 0.24;
    h += vnoise(p3) * 0.14;
    h += vnoise(p4) * 0.08;
    return h;
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float eps = 0.55;
    float dist = length(cameraPosition - vWorldPos);
    // Softly dampen high-frequency sparkle in far distance to eliminate aliasing shimmer
    float detailFade = 1.0 - smoothstep(220.0, 1150.0, dist);

    float hC = waveHeight(xz, uTime);
    float hX = waveHeight(xz + vec2(eps, 0.0), uTime);
    float hZ = waveHeight(xz + vec2(0.0, eps), uTime);

    float strength = uWaveStrength * mix(0.32, 1.0, detailFade);
    vec3 N = normalize(vec3((hC - hX) * strength, 1.0, (hC - hZ) * strength));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Physical water Schlick Fresnel (F0 = 0.02 for clean dielectric water)
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.2);

    // Deep Pacific blue -> turquoise shallow tint driven by wave trough/crest scattering
    float crest = smoothstep(0.55, 0.98, hC);
    vec3 waterBody = mix(uDeepColor, uShallowColor, crest * 0.45 + (1.0 - fresnel) * 0.15);

    // Subtle sky + horizon reflection gradient along reflected view ray
    vec3 R = reflect(-V, N);
    float reflH = clamp(R.y, 0.0, 1.0);
    vec3 envRefl = mix(uHorizonColor, uSkyColor, smoothstep(0.0, 0.58, reflH));

    // Crisp sun specular glitter (dual lobe: tight sun disk + warm broad sheen)
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float specTight = pow(NdotH, uSpecularPower) * 2.4;
    float specBroad = pow(NdotH, 36.0) * 0.22;
    vec3 sunSpec = uSunColor * (specTight + specBroad) * max(L.y * 1.4, 0.08);

    // Subtle bright seafoam flecks on highest swells (natural Pacific ocean feel)
    float foam = smoothstep(0.92, 1.08, hC) * 0.24 * detailFade;
    vec3 foamColor = mix(uHorizonColor, vec3(0.94, 0.97, 0.99), 0.7);

    vec3 col = mix(waterBody, envRefl, clamp(fresnel * 0.88 + 0.08, 0.0, 0.92));
    col += sunSpec;
    col = mix(col, foamColor, foam);

    // Match scene FogExp2 seamlessly so horizon ocean dissolves cleanly into California haze
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createRealisticWaterMaterial(opts: RealisticWaterOptions = {}): THREE.ShaderMaterial {
  const uniforms: RealisticWaterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.52, 0.38).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1d6) },
    uDeepColor: { value: new THREE.Color(opts.deepColor ?? 0x092c44) },
    uShallowColor: { value: new THREE.Color(opts.shallowColor ?? 0x166474) },
    uSkyColor: { value: new THREE.Color(0x3a70a8) },
    uHorizonColor: { value: new THREE.Color(0xc5d6e4) },
    uFogColor: { value: new THREE.Color(0xc4d3df) },
    uFogDensity: { value: 0.00062 },
    uWaveScale: { value: opts.waveScale ?? 1.0 },
    uWaveStrength: { value: opts.waveStrength ?? 1.45 },
    uSpecularPower: { value: opts.specularPower ?? 260.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: opts.transparent ?? false,
    depthWrite: !(opts.transparent ?? false),
    fog: false,
  });
}
