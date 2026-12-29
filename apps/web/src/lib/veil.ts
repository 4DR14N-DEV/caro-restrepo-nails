import { currentTheme } from "./theme";

// El velo de la portada: una gasa translúcida que ondula despacio, con un filo dorado, y suelta
// destellos que caen y se apagan. Se dibuja con WebGL en un solo paso, sin librerías. Es un adorno:
// sin WebGL queda el fondo liso, y quien pide menos movimiento lo ve quieto.

const VERTEX = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

// `size` va en píxeles de la página, para que el velo tenga el mismo tamaño de pliegue en cualquier
// pantalla. `dark` pasa de 0 a 1 al cambiar de tema.
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float scale;
uniform float time;
uniform float dark;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Una tira de gasa entre dos bordes que ondulan. Donde se acercan la tela se junta y se ve más
// tupida; donde se cruzan, se da vuelta. Devuelve luz, opacidad, filo y distancia al borde de abajo.
vec4 gauze(vec2 p, float phase, float middle, float width) {
  float t = time * 0.11 + phase;
  float x = p.x;
  float drift = 0.10 * sin(x * 1.5 + t * 1.7) + 0.07 * sin(x * 2.9 - t * 1.15 + phase);
  float top = middle + drift + width * (0.62 + 0.42 * sin(x * 1.25 - t * 0.9 + phase * 2.0));
  float bottom = middle + drift * 0.55 - width * (0.52 + 0.40 * sin(x * 1.7 + t * 1.05 + 1.3));
  float span = top - bottom;
  // Al darse vuelta la tira es un hilo: ahí no hay pliegues, solo la tela junta.
  float open = smoothstep(0.004, 0.075, abs(span));
  float s = mix(0.5, (p.y - bottom) / (span + (span < 0.0 ? -0.004 : 0.004)), smoothstep(0.0, 0.006, abs(span)));
  float half_ = abs(span) * 0.5 + 0.0016;
  float inside = smoothstep(half_ + 0.0022, half_ - 0.0010, abs(p.y - (top + bottom) * 0.5));
  // Pliegues a lo largo, más juntos hacia un lado, que se corren con el viento.
  float u = s + 0.10 * sin(x * 2.3 + t * 1.4 + s * 3.0);
  float a = u * 15.0 + 2.2 * sin(x * 1.6 - t * 1.2) + phase * 5.0;
  float b = u * 31.0 - 1.6 * sin(x * 2.4 + t * 0.9) + phase;
  float slope = (cos(a) * 0.68 + cos(b) * 0.32) * open;
  float light = 0.5 + 0.5 * slope;
  float shine = (pow(max(0.0, cos(a * 0.5 + 0.6)), 22.0) * 0.8 + pow(light, 9.0) * 0.4) * open;
  float gathered = clamp(0.055 / (abs(span) + 0.05), 0.0, 0.62);
  float alpha = inside * (0.20 + 0.26 * abs(slope) + gathered);
  float away = min(abs(p.y - top), abs(p.y - bottom));
  float hem = smoothstep(0.0052, 0.0, away) * (0.45 + 0.55 * light);
  return vec4(light + shine, alpha, hem, min(top, bottom) - p.y);
}

// Destellos: uno por celda, cada uno con su lugar, su ritmo y su momento.
float dust(vec2 p, float cell, float speed, float seed) {
  vec2 q = p / cell;
  q.y += time * speed / cell;
  q.x += 0.35 * sin(time * 0.25 + q.y * 0.7 + seed);
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float r = hash(id + seed);
  if (r > 0.42) return 0.0;
  vec2 at = (vec2(hash(id + seed + 3.1), hash(id + seed + 7.7)) - 0.5) * 0.62;
  vec2 d = abs(f - at) * cell;
  float wink = pow(0.5 + 0.5 * sin(time * (0.7 + 1.6 * hash(id + 1.7)) + r * 60.0), 5.0);
  float core = exp(-dot(d, d) * 1.1);
  float rays = exp(-d.x * 1.5) * exp(-d.y * 0.34) + exp(-d.y * 1.5) * exp(-d.x * 0.34);
  return (core * 1.15 + rays * 0.5 * step(r, 0.2)) * wink;
}

void main() {
  vec2 px = gl_FragCoord.xy / scale;
  float unit = clamp(size.x, 520.0, 1250.0);
  vec2 p = (px - vec2(size.x * 0.5, size.y)) / unit;
  // Cruza en diagonal, desde arriba a la izquierda.
  float c = cos(-0.36), s = sin(-0.36);
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);

  float tall = size.y / unit;
  vec4 back = gauze(q + vec2(0.4, 0.0), 2.4, -tall * 0.52, 0.19);
  vec4 front = gauze(q, 0.0, -tall * 0.24, 0.17);

  vec3 shadow = mix(vec3(0.80, 0.60, 0.58), vec3(0.42, 0.10, 0.23), dark);
  vec3 lit = mix(vec3(1.0, 0.985, 0.975), vec3(1.0, 0.58, 0.72), dark);
  vec3 gold = mix(vec3(0.74, 0.52, 0.20), vec3(1.0, 0.84, 0.54), dark);
  float strength = mix(0.74, 0.62, dark);

  vec4 color = vec4(0.0);
  vec3 cloth = mix(shadow, lit, clamp(back.x * mix(0.92, 0.70, dark), 0.0, 1.0));
  float alpha = back.y * strength * 0.72;
  color = vec4(cloth * alpha, alpha);
  color = mix(color, vec4(gold, 1.0), back.z * 0.34);
  cloth = mix(shadow, lit, clamp(front.x * mix(0.92, 0.78, dark), 0.0, 1.0));
  alpha = front.y * strength;
  color = vec4(cloth * alpha, alpha) + color * (1.0 - alpha);
  color = mix(color, vec4(gold, 1.0), front.z * 0.6);

  // Los destellos se sueltan del velo: hay más sobre él y justo debajo, y se pierden al caer.
  float near = max(exp(-max(front.w, 0.0) * 3.4), exp(-max(back.w, 0.0) * 3.0) * 0.85);
  near *= smoothstep(-0.55, -0.02, max(front.w, back.w)) * 0.85 + 0.15;
  float glow = dust(px, 74.0, 9.0, 1.0) + dust(px + 31.0, 118.0, 14.0, 5.0) + dust(px + 7.0, 47.0, 6.0, 9.0) * 0.55;
  glow = clamp(glow * near * mix(1.0, 1.1, dark), 0.0, 1.0);
  vec3 spark = mix(gold, vec3(1.0, 0.97, 0.88), glow * mix(0.35, 0.7, dark));
  color = vec4(spark * glow, glow) + color * (1.0 - glow);
  gl_FragColor = color;
}`;

// Cuadros por segundo: el velo es lento, y así el celular no se calienta.
const FRAME_MS = 1000 / 30;
// Cuántos cuadros lentos seguidos hacen falta para bajar el detalle.
const SLOW_MS = 75;
const SLOW_FRAMES = 10;

// Dibuja el velo en un <canvas> hasta que se llame a la función que devuelve.
export function startVeil(canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!gl) return () => undefined;

  const shader = (type: number, source: string) => {
    const created = gl.createShader(type);
    if (!created) return undefined;
    gl.shaderSource(created, source);
    gl.compileShader(created);
    return created;
  };
  const vertex = shader(gl.VERTEX_SHADER, VERTEX);
  const fragment = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return () => undefined;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => undefined;
  gl.useProgram(program);
  // Un triángulo que cubre todo el lienzo.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [size, scale, time, darkness] = ["size", "scale", "time", "dark"].map(uniform);

  // Quieto si se pide menos movimiento.
  let still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let dark = currentTheme() === "dark" ? 1 : 0;
  let frame = 0;
  let last = 0;
  // Arranca con el velo ya formado, no desde cero.
  let clock = 24;
  let visible = true;
  // Si el equipo no llega a dibujarlo a tiempo, se baja el detalle; si ni así, queda quieto.
  let detail = 1;
  let late = 0;

  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!gl || width === 0 || height === 0) return;
    // La tela es difusa: con un punto por píxel de la página alcanza, y en pantallas grandes, menos.
    const ratio = (width > 1500 ? 0.75 : 1) * detail;
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.uniform2f(size ?? null, width, height);
    gl.uniform1f(scale ?? null, ratio);
    gl.uniform1f(time ?? null, clock);
    gl.uniform1f(darkness ?? null, dark);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const passed = now - last;
    if (passed < FRAME_MS) return;
    last = now;
    // Más de un segundo no es lentitud: es que estaba en otra pestaña.
    late = passed > SLOW_MS && passed < 1000 ? late + 1 : 0;
    if (visible && late >= SLOW_FRAMES) {
      late = 0;
      detail *= 0.6;
      if (detail < 0.3) {
        cancelAnimationFrame(frame);
        still = true;
        return;
      }
    }
    // Después de estar en otra pestaña sigue donde quedó, sin saltos.
    clock += Math.min(passed, 100) / 1000;
    const goal = currentTheme() === "dark" ? 1 : 0;
    dark += (goal - dark) * 0.12;
    if (visible) draw();
  }

  const watching = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
  });
  watching.observe(canvas);
  const redraw = () => {
    if (still) {
      dark = currentTheme() === "dark" ? 1 : 0;
      draw();
    }
  };
  const themes = new MutationObserver(redraw);
  themes.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  window.addEventListener("resize", redraw);

  draw();
  if (!still) frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    watching.disconnect();
    themes.disconnect();
    window.removeEventListener("resize", redraw);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
