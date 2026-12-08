import { useEffect, useRef } from "react";
import type { GlassSettings } from "../types/ipc";

const VERTEX_SHADER = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_aurora;
uniform float u_refraction;
uniform float u_chromatic;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);

  // Obsidian base
  vec3 base = vec3(0.031, 0.031, 0.047);

  // Aurora Flow waves
  float n1 = noise(p * 2.1 + vec2(u_time * 0.12, -u_time * 0.07));
  float n2 = noise(p * 3.4 - vec2(u_time * 0.09, u_time * 0.11));
  float wave = sin(p.x * 2.6 + n1 * 3.0 + u_time * 0.25) * 0.5 + 0.5;
  float ribbon = smoothstep(0.18, 0.88, wave * n2);

  vec3 violet = vec3(0.467, 0.443, 0.627);
  vec3 blue = vec3(0.325, 0.435, 0.569);
  vec3 teal = vec3(0.286, 0.486, 0.471);

  vec3 aurora = mix(violet, blue, clamp(uv.x + n1 * 0.2, 0.0, 1.0));
  aurora = mix(aurora, teal, clamp(uv.y * 0.7 + n2 * 0.3, 0.0, 1.0));

  // Mouse-reactive specular glass refraction
  float dist = length(p - m);
  float lens = exp(-dist * dist * 5.5) * u_refraction;
  vec3 silver = vec3(0.753, 0.753, 0.808);
  vec3 chroma = vec3(
    exp(-length(p - m + vec2(0.008 * u_chromatic, 0.0)) * 5.0),
    exp(-length(p - m) * 5.0),
    exp(-length(p - m - vec2(0.008 * u_chromatic, 0.0)) * 5.0)
  ) * 0.07 * u_chromatic;

  vec3 col = base + aurora * ribbon * 0.22 * u_aurora + silver * lens * 0.09 + chroma;
  // Subtle micrograin
  float grain = (hash(uv * u_resolution + fract(u_time)) - 0.5) * 0.015;
  col += grain;

  outColor = vec4(col, 1.0);
}
`;

export function AuroraCanvas({ settings }: { settings: GlassSettings }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      mouseRef.current = {
        x: e.clientX / Math.max(window.innerWidth, 1),
        y: 1.0 - e.clientY / Math.max(window.innerHeight, 1),
      };
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, "u_time");
    const uRes = gl.getUniformLocation(prog, "u_resolution");
    const uMouse = gl.getUniformLocation(prog, "u_mouse");
    const uAurora = gl.getUniformLocation(prog, "u_aurora");
    const uRefract = gl.getUniformLocation(prog, "u_refraction");
    const uChroma = gl.getUniformLocation(prog, "u_chromatic");

    let raf = 0;
    const start = performance.now();

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }

      gl.useProgram(prog);
      const speed = settings.reduced_motion ? 0 : settings.aurora_speed / 100;
      gl.uniform1f(uTime, ((now - start) / 1000) * speed);
      gl.uniform2f(uRes, w, h);
      gl.uniform2f(uMouse, mouseRef.current.x, mouseRef.current.y);
      gl.uniform1f(uAurora, settings.aurora_intensity / 100);
      gl.uniform1f(uRefract, settings.refraction_intensity / 100);
      gl.uniform1f(uChroma, settings.chromatic_aberration / 100);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!settings.reduced_motion && settings.preset !== "eco_mode") {
        raf = requestAnimationFrame(render);
      }
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, [settings]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
}
