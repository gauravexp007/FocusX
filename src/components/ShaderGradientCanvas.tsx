import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface ShaderGradientPalette {
  id: string;
  label: string;
  color1: string;
  color2: string;
  color3: string;
  swatch: string;
}

export const SHADER_GRADIENT_PALETTES: ShaderGradientPalette[] = [
  {
    id: 'emerald',
    label: 'Emerald Calm',
    color1: '#059669',
    color2: '#2DD4BF',
    color3: '#F472B6',
    swatch: 'linear-gradient(135deg, #059669 0%, #2DD4BF 52%, #F472B6 100%)',
  },
  {
    id: 'rose',
    label: 'Rose Quartz',
    color1: '#E11D6C',
    color2: '#FB7185',
    color3: '#FDBA74',
    swatch: 'linear-gradient(135deg, #E11D6C 0%, #FB7185 52%, #FDBA74 100%)',
  },
  {
    id: 'twilight',
    label: 'Midnight Flow',
    color1: '#4338CA',
    color2: '#8B5CF6',
    color3: '#38BDF8',
    swatch: 'linear-gradient(135deg, #4338CA 0%, #8B5CF6 52%, #38BDF8 100%)',
  },
  {
    id: 'amber',
    label: 'Study Warmth',
    color1: '#EA580C',
    color2: '#F59E0B',
    color3: '#EC4899',
    swatch: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 52%, #EC4899 100%)',
  },
];

interface ShaderGradientCanvasProps {
  palette: ShaderGradientPalette;
  pulseSignal: number;
  pulseOrigin?: { x: number; y: number };
  speed?: number;
  className?: string;
}

/**
 * Inspired by https://github.com/ruucm/shadergradient — 3D displaced fluid mesh
 * gradient rendered via custom Three.js GLSL shaders with smooth palette morphing,
 * cursor warp, and interactive click/game ripples.
 */
const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform float uDensity;
  uniform float uFrequency;
  uniform vec2 uMouse;
  uniform float uPulse;
  uniform vec2 uPulseOrigin;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vNormalDir;
  varying vec3 vViewPos;

  // Classic 3D Simplex Noise (Ashima Arts)
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float computeElevation(vec3 p) {
    float n1 = snoise(vec3(p.x * 0.28 * uDensity + uTime * 0.22, p.y * 0.28 * uDensity - uTime * 0.16, uTime * 0.18));
    float n2 = snoise(vec3(p.x * 0.54 * uFrequency - uTime * 0.14, p.y * 0.54 * uFrequency + uTime * 0.20, uTime * 0.12 + 4.2));
    float swell = sin(p.x * 0.42 + uTime * 0.55) * cos(p.y * 0.36 - uTime * 0.42) * 0.35;

    // Smooth interactive cursor magnetic bulge
    vec2 mouseWorld = uMouse * 3.8;
    float dMouse = length(p.xy - mouseWorld);
    float mouseWave = exp(-dMouse * 0.48) * 0.72 * sin(dMouse * 2.2 - uTime * 2.4);

    // Expanding interactive ripple ring on clicks / mini-game wins
    vec2 originWorld = (uPulseOrigin * 2.0 - 1.0) * 3.4;
    float dPulse = length(p.xy - originWorld);
    float rippleRadius = (1.0 - uPulse) * 7.5;
    float ring = exp(-pow(dPulse - rippleRadius, 2.0) * 1.4) * sin((dPulse - rippleRadius) * 4.2) * uPulse * 1.15;

    return (n1 * 0.72 + n2 * 0.28 + swell) * uStrength + mouseWave + ring;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;
    float elev = computeElevation(pos);
    pos.z += elev;

    // Finite-difference normal for silk-like 3D light sheen
    float eps = 0.08;
    float elevX = computeElevation(position + vec3(eps, 0.0, 0.0));
    float elevY = computeElevation(position + vec3(0.0, eps, 0.0));
    vec3 tangentX = normalize(vec3(eps, 0.0, elevX - elev));
    vec3 tangentY = normalize(vec3(0.0, eps, elevY - elev));
    vec3 displacedNormal = normalize(cross(tangentX, tangentY));

    vElevation = elev;
    vNormalDir = normalize(normalMatrix * displacedNormal);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform float uTime;
  uniform float uPulse;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vNormalDir;
  varying vec3 vViewPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec3 N = normalize(vNormalDir);
    vec3 V = normalize(vViewPos);

    // Smooth 3-stop organic gradient blend driven by 3D wave height & UV flow
    float t1 = smoothstep(-1.35, 1.45, vElevation + (vUv.x - 0.5) * 0.85);
    float t2 = smoothstep(-0.95, 1.35, vElevation * 0.85 + (vUv.y - 0.45) * 1.15 + sin(uTime * 0.35 + vUv.x * 3.1) * 0.22);

    vec3 baseColor = mix(uColor1, uColor2, t1);
    baseColor = mix(baseColor, uColor3, t2 * 0.78);

    // Soft silk directional lighting + Fresnel rim glow (signature ShaderGradient feel)
    vec3 lightDir1 = normalize(vec3(0.55, 0.75, 0.9));
    vec3 lightDir2 = normalize(vec3(-0.7, -0.45, 0.65));
    float diff1 = max(dot(N, lightDir1), 0.0);
    float diff2 = max(dot(N, lightDir2), 0.0);

    vec3 halfVec = normalize(lightDir1 + V);
    float spec = pow(max(dot(N, halfVec), 0.0), 18.0) * 0.28;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4) * 0.24;

    vec3 col = baseColor * (0.76 + diff1 * 0.34 + diff2 * 0.16);
    col += vec3(1.0, 0.97, 0.99) * (spec + fresnel);

    // Subtle celebratory shimmer boost during interactive ripples
    col += uColor2 * (uPulse * 0.12);

    // Very fine film grain (ruucm/shadergradient grain texture)
    float grain = (hash(gl_FragCoord.xy + fract(uTime) * 60.0) - 0.5) * 0.032;
    col = clamp(col + grain, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ShaderGradientCanvas: React.FC<ShaderGradientCanvasProps> = ({
  palette,
  pulseSignal,
  pulseOrigin = { x: 0.5, y: 0.5 },
  speed = 0.75,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const targetColorsRef = useRef({
    c1: new THREE.Color(palette.color1),
    c2: new THREE.Color(palette.color2),
    c3: new THREE.Color(palette.color3),
  });
  const pulseStateRef = useRef({
    value: 0,
    origin: new THREE.Vector2(pulseOrigin.x, pulseOrigin.y),
  });
  const speedRef = useRef(speed);

  useEffect(() => {
    targetColorsRef.current.c1.set(palette.color1);
    targetColorsRef.current.c2.set(palette.color2);
    targetColorsRef.current.c3.set(palette.color3);
  }, [palette.color1, palette.color2, palette.color3]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (pulseSignal > 0) {
      pulseStateRef.current.value = 1;
      pulseStateRef.current.origin.set(pulseOrigin.x, 1 - pulseOrigin.y);
    }
  }, [pulseSignal, pulseOrigin.x, pulseOrigin.y]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, -0.5, 6.2);
    camera.lookAt(0, 0, 0);

    const segments = isSoftwareGl ? 56 : 96;
    const geometry = new THREE.PlaneGeometry(13.5, 13.5, segments, segments);

    const uniforms = {
      uTime: { value: 0 },
      uStrength: { value: 1.55 },
      uDensity: { value: 1.15 },
      uFrequency: { value: 1.35 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uPulse: { value: 0 },
      uPulseOrigin: { value: new THREE.Vector2(0.5, 0.5) },
      uColor1: { value: new THREE.Color(palette.color1) },
      uColor2: { value: new THREE.Color(palette.color2) },
      uColor3: { value: new THREE.Color(palette.color3) },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -0.34;
    mesh.rotation.z = 0.16;
    scene.add(mesh);

    const mouseTarget = new THREE.Vector2(0, 0);

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseTarget.set(
        THREE.MathUtils.clamp(nx, -1.2, 1.2),
        THREE.MathUtils.clamp(ny, -1.2, 1.2)
      );
    };

    const handlePointerLeave = () => {
      mouseTarget.set(0, 0);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (fn: () => void) => {
      if (isSoftwareGl) {
        rafId = window.requestAnimationFrame(() => {
          timerId = window.setTimeout(fn, 16);
        });
      } else {
        rafId = window.requestAnimationFrame(fn);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!reducedMotion) {
        uniforms.uTime.value += dt * speedRef.current;
      }

      // Smoothly morph shader gradient colors when user switches moods
      const lerpFactor = 1 - Math.exp(-4.5 * dt);
      uniforms.uColor1.value.lerp(targetColorsRef.current.c1, lerpFactor);
      uniforms.uColor2.value.lerp(targetColorsRef.current.c2, lerpFactor);
      uniforms.uColor3.value.lerp(targetColorsRef.current.c3, lerpFactor);

      // Smoothly damp cursor warp
      uniforms.uMouse.value.x = THREE.MathUtils.damp(uniforms.uMouse.value.x, mouseTarget.x, 4.5, dt);
      uniforms.uMouse.value.y = THREE.MathUtils.damp(uniforms.uMouse.value.y, mouseTarget.y, 4.5, dt);

      // Decay interactive ripple wave
      if (pulseStateRef.current.value > 0.002) {
        pulseStateRef.current.value = Math.max(0, pulseStateRef.current.value - dt * 0.92);
        uniforms.uPulse.value = pulseStateRef.current.value;
        uniforms.uPulseOrigin.value.copy(pulseStateRef.current.origin);
      } else {
        uniforms.uPulse.value = 0;
      }

      // Gentle camera sway tied to pointer
      camera.position.x = THREE.MathUtils.damp(camera.position.x, mouseTarget.x * 0.35, 3, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, -0.5 + mouseTarget.y * 0.25, 3, dt);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (!reducedMotion) {
        afterDraw(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (webglFailed) {
    return (
      <div
        className={`w-full h-full ${className}`}
        style={{ background: palette.swatch }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full overflow-hidden ${className}`}
      aria-hidden="true"
    />
  );
};
