/**
 * The arch of the end of a module, drawn by the graphics card (WebGL 1, no library): two piers and as many stones as the
 * module has objectives. Each stone has its angle, how far it stands from its place, its light and its presence ; the two
 * halves may lean and move apart. Behind, one light, which falls on the floor through the opening and every empty place.
 *
 * `dessine` draws one image from numbers only: nothing moves by itself. Without WebGL `creerArche` returns null, and the
 * stage fills the same outlines in SVG (`arche-en-scene.ts`).
 */
export const G = {
  /** Inner and outer radius of the ring. */
  r0: 1,
  r1: 1.46,
  /** Half its depth, and the height of a pier. */
  hd: 0.36,
  hp: 1.12,
  biseau: 0.036,
  joint: 0.012,
  /** From one arch to the next, seven modules in a row. */
  pas: 8,
} as const;
/** No module holds more objectives than this ; the shader counts on it. */
export const MAX_PIERRES = 9;
const PI = Math.PI;

/** Where `n` stones are cut, from 0 (the left foot) to 1 (the right one) ; the places left over lie on the right foot. */
export type Coupe = readonly number[];
export const coupeDe = (n: number): Coupe => {
  const k = Math.max(1, Math.min(MAX_PIERRES, Math.round(n)));
  return Array.from({ length: MAX_PIERRES + 1 }, (_, i) => Math.min(1, i / k));
};
/** Between two cuts, while the same ring is cut again. */
export const entreCoupes = (a: Coupe, b: Coupe, x: number): Coupe =>
  a.map((v, i) => v + (b[i]! - v) * x);
/** The two sides of stone `i`, in radians: 0 is the right foot, pi the left one. */
export const pan = (c: Coupe, i: number): readonly [number, number] => [
  PI * (1 - c[i + 1]!),
  PI * (1 - c[i]!),
];
/** The half a stone belongs to ; a stone at the very top goes with the right one. */
export const cote = (c: Coupe, i: number): 'g' | 'd' => {
  const [a, b] = pan(c, i);
  return (a + b) / 2 > PI / 2 + 0.01 ? 'g' : 'd';
};
/** Which place each stone takes, in the order he lays them: the two feet first, the top one last. */
export const ordreDePose = (n: number): readonly number[] =>
  Array.from({ length: n }, (_, k) => (k % 2 === 0 ? k / 2 : n - 1 - (k - 1) / 2));

export interface Camera {
  readonly eye: readonly number[];
  readonly R: readonly number[];
  readonly U: readonly number[];
  readonly F: readonly number[];
  readonly f: number;
  readonly W: number;
  readonly H: number;
  readonly cx: number;
  readonly cy: number;
}
/** How a half stands: its lean, the point it leans on, how far it is, its presence. */
export interface Groupe {
  readonly a: number;
  readonly px: number;
  readonly dx: number;
  readonly o: number;
}
export interface Pierre {
  readonly a0: number;
  readonly a1: number;
  /** Out of its place by this much, along its own radius. */
  readonly e: number;
  readonly l: number;
  readonly o: number;
  readonly cote: 'g' | 'd';
}
export interface UneArche {
  readonly z: number;
  readonly g: Groupe;
  readonly d: Groupe;
  readonly pierres: readonly Pierre[];
  readonly joint?: number;
  readonly onde?: readonly [number, number];
  /** The light on the floor falls through this one. */
  readonly lumiere?: boolean;
}
export interface Image3D {
  readonly jour: number;
  readonly zl: number;
}
/** What a device spares: how many dots it paints for a pixel, and the reflection on the floor. */
export interface Finesse {
  readonly densite: number;
  readonly reflet: boolean;
}
export const FINESSES: readonly Finesse[] = [
  { densite: 2, reflet: true },
  { densite: 1.25, reflet: true },
  { densite: 0.85, reflet: false },
];
export interface Arche {
  readonly dessine: (
    image: Image3D,
    cam: Camera,
    arches: readonly UneArche[],
    finesse: Finesse,
    clair: boolean,
  ) => void;
  /** The graphics card is given back: a browser holds only a few at once. */
  readonly rends: () => void;
}

const VS = `
attribute vec3 c; attribute vec3 n;
uniform vec4 uS; uniform vec3 uD; uniform vec4 uG; uniform vec3 uO; uniform float uM;
uniform vec3 eye, R, U, F; uniform vec4 uP;
varying vec3 vP, vN; varying vec2 vC; varying float vA, vS;
void main() {
  float b = uD.y; vec3 p, m; float z = c.z * (uD.x - b) + n.z * b;
  if (uD.z > .5) {
    float r = uS.z + uO.x + c.y * (uS.w - b) + n.y * b;
    float a = uS.x + c.x * (uS.y - (b + ${G.joint}) / r) + n.x * b / r;
    vec2 e = vec2(cos(a), sin(a)); p = vec3(r * e, z); p.y += uO.z;
    m = vec3(n.x * vec2(-e.y, e.x) + n.y * e, n.z); vA = a; vS = .4 + .6 * (1. - abs(a - 1.5708) / 1.5708);
  } else {
    p = vec3(uS.x + c.x * (uS.y - b) + n.x * b, uS.z + c.y * (uS.w - b) + n.y * b, z); m = n; vA = 9.; vS = .4 * p.y / uO.z;
  }
  float s = sin(uG.x), k = cos(uG.x); vec2 q = p.xy - vec2(uG.y, 0.);
  p.xy = vec2(k * q.x - s * q.y, s * q.x + k * q.y) + vec2(uG.y + uG.z, 0.); m.xy = vec2(k * m.x - s * m.y, s * m.x + k * m.y);
  p.z += uO.y; p.y *= uM; m.y *= uM; vP = p; vN = m; vC = c.xy;
  vec3 d = p - eye; float zc = dot(F, d);
  gl_Position = vec4(dot(R, d) * uP.x + uP.z * zc, dot(U, d) * uP.y + uP.w * zc, (zc * 60.1 - 12.) / 59.9, zc);
}`;
const FS = `
precision highp float;
varying vec3 vP, vN; varying vec2 vC; varying float vA, vS;
uniform vec3 eye; uniform float uL, uA, uJour, uClair, uM, uZ, uJoint; uniform vec2 uOnde;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 N = normalize(vN), V = normalize(eye - vP);
  vec3 K = normalize(vec3(-.55, .8 * uM, .72)), Lb = vec3(0., 1.35 * uM, uZ - 2.4) - vP; float db = length(Lb); Lb /= db;
  float d1 = pow(max(0., dot(N, K) * .62 + .38), 1.7), d2 = max(0., dot(N, Lb)) * 2.2 / (1. + .32 * db * db), nv = max(0., dot(N, V));
  float sp = pow(max(0., dot(N, normalize(K + V))), 70.), fr = pow(1. - nv, 4.), q = clamp(vC.y * .5 + .5, 0., 1.);
  float spb = pow(max(0., dot(N, normalize(Lb + V))), 18.);
  vec3 sombre = vec3(.088, .098, .130) * (.40 + 1.45 * d1) + vec3(.16, .40, .96) * d2 * uJour + vec3(.42, .64, 1.) * spb * .5 * uJour + vec3(.62, .74, 1.) * sp * .34 + vec3(.22, .36, .8) * fr * .34;
  vec3 vive = mix(vec3(.965, .985, 1.), vec3(.40, .635, 1.), smoothstep(-.05, 1.1, q)) * mix(vec3(.20, .40, .92), vec3(1.), clamp(pow(max(0., N.z), .8) + .30 * max(0., dot(N, Lb)) + .16 * max(0., N.y), 0., 1.)) + vec3(1.) * sp * .25;
  if (uClair > .5) {
    sombre = mix(vec3(.60, .635, .72), vec3(.925, .935, .955), clamp(d1 * 1.25 + .08, 0., 1.)) - vec3(.10, .06, .0) * min(1., d2) * .6 * uJour + vec3(1.) * sp * .35;
    vive = mix(vec3(.43, .655, 1.), vec3(.10, .335, .88), smoothstep(-.05, 1.1, q)) * (.70 + .34 * max(0., N.z)) + vec3(.8, .88, 1.) * sp * .35;
  }
  vec3 teinte = (uClair > .5 ? vec3(.42, .60, .98) : vec3(.15, .38, .97)) * (.45 + .55 * max(0., N.z)); vec3 col = mix(mix(sombre, teinte, smoothstep(0., .5, uL)), vive, smoothstep(.35, 1., uL));
  float o = exp(-pow((vS - uOnde.x) * 7., 2.)) * uOnde.y, j = vA < 8. ? exp(-pow((vA - 1.5708) * 5.2, 2.)) * uJoint : 0.;
  float w = clamp(o * .9 + j * (.55 + .4 * max(0., N.z)), 0., 1.); col = mix(mix(col, uClair > .5 ? vec3(.45, .64, 1.) : vec3(.16, .40, .98), smoothstep(0., .55, w)), uClair > .5 ? vec3(.12, .37, .92) : vec3(.93, .97, 1.), smoothstep(.35, 1., w));
  float a = uA; if (uM < 0.) a *= (uClair > .5 ? .16 : .30) * exp(vP.y * 1.15);
  col += (h(gl_FragCoord.xy) - .5) / 160.;
  gl_FragColor = vec4(max(col, 0.) * a, a);
}`;
const VF = 'attribute vec2 c; void main() { gl_Position = vec4(c, 0., 1.); }';
const FF = `
precision highp float;
uniform vec3 eye, R, U, F, uSol; uniform vec4 uP, uT[${MAX_PIERRES}]; uniform vec2 uRes, uH; uniform float uJour, uClair, uZ, uHp;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 nd = gl_FragCoord.xy / uRes * 2. - 1.;
  vec3 d = normalize(F + R * ((nd.x - uP.z) / uP.x) + U * ((nd.y - uP.w) / uP.y));
  float q = length(cross(d, vec3(0., 1.35, uZ - 4.) - eye)); float g = exp(-q * q * .16) * .55 + exp(-q * q * 1.1) * .45;
  float sol = smoothstep(0., .13, -d.y), m = 0., att = 0., om = 0.;
  if (d.y < -.004) {
    vec3 P = eye + d * (-eye.y / d.y); vec3 L = vec3(0., 4.7, uZ - 4.4); float av = P.z - uZ;
    if (av > .0) {
      vec3 Q = L + (P - L) * ((uZ - L.z) / (P.z - L.z)); Q.x = (Q.x - (uH.x + uH.y) * .5) / (1. + (uH.y - uH.x) * .5); float s = .02 + .085 * av;
      vec2 e = vec2(Q.x, Q.y - uHp); float r = length(e), sd = Q.y > uHp ? r - 1. : abs(Q.x) - 1.; m = 1. - smoothstep(-s, s, sd);
      float a = atan(e.y, e.x); for (int i = 0; i < ${MAX_PIERRES}; i++) { float v = uT[i].w > .5 ? uT[i].z : .46; float w = smoothstep(uT[i].x - s * .5, uT[i].x + s * .5, a) * (1. - smoothstep(uT[i].y - s * .5, uT[i].y + s * .5, a)); m = max(m, w * (1. - smoothstep(1. + v - s, 1. + v + s, r)) * step(0., e.y)); }
      att = exp(-.30 * av);
    } else { m = exp(-pow(abs(P.x), 4.) * .22) * smoothstep(-26., 0., av); att = .36 + .64 * exp(av * .45); }
    vec2 b = vec2(min(abs(P.x - 1.23 - uH.y), abs(P.x + 1.23 - uH.x)), P.z - uZ); om = exp(-dot(max(abs(b) - vec2(.2, .32), 0.), max(abs(b) - vec2(.2, .32), 0.)) * 9.);
  }
  vec3 c;
  if (uClair > .5) { c = mix(uSol, vec3(.70, .81, 1.), g * uJour * .62 * mix(1., .4, sol)); c = mix(c, vec3(.60, .755, 1.), m * att * uJour * .8); c *= 1. - .20 * om * sol; }
  else { c = vec3(.07, .20, .62) * g * uJour * mix(1., .45, sol) + vec3(.55, .74, 1.) * pow(g, 5.) * .42 * uJour * (1. - sol); c += (vec3(.13, .36, .95) * .62 + vec3(.5, .66, 1.) * .30 * att) * m * att * uJour; c *= 1. - .6 * om * sol; }
  c += (h(gl_FragCoord.xy) - .5) / 170.;
  gl_FragColor = vec4(c, 1.);
}`;

/** A block with soft edges: each face goes to the middle of its bevels, its normals with it. */
function bloc(): readonly [Float32Array, Uint16Array] {
  const axe = (n: number) => {
    const o: (readonly [number, number])[] = [];
    const [T, B] = [PI / 4, 3];
    for (let j = 0; j <= B; j++) o.push([-1, -T * (1 - j / B)]);
    for (let i = 1; i < n; i++) o.push([-1 + (2 * i) / n, 0]);
    for (let j = 0; j <= B; j++) o.push([1, (T * j) / B]);
    return o;
  };
  // The long side of a stone is curved: a module of two objectives has very long ones.
  const axes = [axe(24), axe(1), axe(1)] as const;
  const v: number[] = [];
  const ix: number[] = [];
  for (let f = 0; f < 3; f++)
    for (const s of [-1, 1]) {
      const [u, w] = [(f + 1) % 3, (f + 2) % 3];
      const [a, b] = [axes[u]!, axes[w]!];
      const d = v.length / 6;
      for (const [cu, tu] of a)
        for (const [cw, tw] of b) {
          const [c, n] = [
            [0, 0, 0],
            [0, 0, 0],
          ];
          c![f] = s;
          c![u] = cu;
          c![w] = cw;
          n![f] = s;
          n![u] = Math.tan(tu);
          n![w] = Math.tan(tw);
          const l = Math.hypot(...n!);
          v.push(...c!, ...n!.map((x) => x / l));
        }
      for (let i = 0; i < a.length - 1; i++)
        for (let j = 0; j < b.length - 1; j++) {
          const p = d + i * b.length + j;
          const q = p + b.length;
          if (s > 0) ix.push(p, q, p + 1, q, q + 1, p + 1);
          else ix.push(p, p + 1, q, q, p + 1, q + 1);
        }
    }
  return [new Float32Array(v), new Uint16Array(ix)];
}

/** The ground of the page, as the shader reads it. */
const SOL = { clair: [0.961, 0.961, 0.969], sombre: [0, 0, 0] } as const;

interface Programme {
  readonly p: WebGLProgram;
  readonly u: Readonly<Record<string, WebGLUniformLocation | null>>;
}

export function creerArche(toile: HTMLCanvasElement): Arche | null {
  const gl = toile.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) return null;
  const fais = (vs: string, fs: string): Programme | null => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const o = gl.createShader(t);
      if (!o) return null;
      gl.shaderSource(o, s);
      gl.compileShader(o);
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    // A driver that refuses the program: the arch goes on in SVG, never a black stage.
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i)?.name;
      if (n) u[n.replace('[0]', '')] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  };
  const [S, D] = [fais(VS, FS), fais(VF, FF)];
  if (!S || !D) return null;
  const u = (P: Programme, nom: string) => P.u[nom] ?? null;
  const [v, ix] = bloc();
  const tampon = (cible: number, d: AllowSharedBufferSource) => {
    const t = gl.createBuffer();
    gl.bindBuffer(cible, t);
    gl.bufferData(cible, d, gl.STATIC_DRAW);
    return t;
  };
  const tv = tampon(gl.ARRAY_BUFFER, v);
  tampon(gl.ELEMENT_ARRAY_BUFFER, ix);
  const tq = tampon(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.CULL_FACE);
  const lie = (O: Programme, c: Camera, clair: boolean) => {
    gl.useProgram(O.p);
    for (const k of ['eye', 'R', 'U', 'F'] as const) gl.uniform3fv(u(O, k), c[k]);
    gl.uniform4f(
      u(O, 'uP'),
      (2 * c.f) / c.W,
      (2 * c.f) / c.H,
      (2 * c.cx) / c.W - 1,
      1 - (2 * c.cy) / c.H,
    );
    gl.uniform1f(u(O, 'uClair'), clair ? 1 : 0);
  };
  return {
    rends: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
    dessine(image, cam, arches, finesse, clair) {
      const d = Math.min(window.devicePixelRatio || 1, finesse.densite);
      const [w, h] = [Math.max(1, Math.round(cam.W * d)), Math.max(1, Math.round(cam.H * d))];
      if (toile.width !== w || toile.height !== h) [toile.width, toile.height] = [w, h];
      const sol = SOL[clair ? 'clair' : 'sombre'];
      gl.clearColor(sol[0], sol[1], sol[2], 1);
      gl.viewport(0, 0, w, h);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const A = arches.find((x) => x.lumiere) ?? arches[0];
      lie(D, cam, clair);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.frontFace(gl.CCW);
      gl.bindBuffer(gl.ARRAY_BUFFER, tq);
      const lc = gl.getAttribLocation(D.p, 'c');
      gl.enableVertexAttribArray(lc);
      gl.vertexAttribPointer(lc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(u(D, 'uRes'), w, h);
      gl.uniform3fv(u(D, 'uSol'), sol);
      gl.uniform1f(u(D, 'uJour'), image.jour);
      gl.uniform1f(u(D, 'uZ'), image.zl);
      gl.uniform1f(u(D, 'uHp'), G.hp);
      gl.uniform2f(u(D, 'uH'), A?.g.dx ?? 0, A?.d.dx ?? 0);
      gl.uniform4fv(
        u(D, 'uT'),
        Array.from({ length: MAX_PIERRES }).flatMap((_, i) => {
          const s = A?.pierres[i];
          return A && s ? [s.a0, s.a1, s.e, s.o * A[s.cote].o] : [9, 9, 0, 1];
        }),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      lie(S, cam, clair);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.bindBuffer(gl.ARRAY_BUFFER, tv);
      const [a, b] = [gl.getAttribLocation(S.p, 'c'), gl.getAttribLocation(S.p, 'n')];
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(b);
      gl.vertexAttribPointer(b, 3, gl.FLOAT, false, 24, 12);
      gl.uniform1f(u(S, 'uJour'), image.jour);
      const tire = () => gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
      // The floor first, upside down ; then the stones themselves.
      for (const mir of finesse.reflet ? [-1, 1] : [1]) {
        if (mir > 0) gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(u(S, 'uM'), mir);
        for (const X of arches) {
          gl.uniform1f(u(S, 'uZ'), X.z);
          gl.uniform1f(u(S, 'uJoint'), X.joint ?? 0);
          gl.uniform2f(u(S, 'uOnde'), X.onde?.[0] ?? 0, X.onde?.[1] ?? 0);
          const pose = (q: Groupe, l: number, o: number) => {
            if (o < 0.01) return false;
            gl.uniform4f(u(S, 'uG'), q.a, q.px, q.dx, 0);
            gl.uniform1f(u(S, 'uL'), l);
            gl.uniform1f(u(S, 'uA'), o);
            return true;
          };
          gl.frontFace(mir > 0 ? gl.CCW : gl.CW);
          gl.uniform3f(u(S, 'uD'), G.hd, G.biseau, 0);
          for (const [q, x] of [
            [X.g, -1],
            [X.d, 1],
          ] as const) {
            if (!pose(q, 0, q.o)) continue;
            const demi = (G.hp - G.joint) / 2;
            gl.uniform4f(u(S, 'uS'), (x * (G.r0 + G.r1)) / 2, (G.r1 - G.r0) / 2, demi, demi);
            gl.uniform3f(u(S, 'uO'), 0, X.z, G.hp);
            tire();
          }
          gl.frontFace(mir > 0 ? gl.CW : gl.CCW);
          gl.uniform3f(u(S, 'uD'), G.hd, G.biseau, 1);
          for (const s of X.pierres) {
            // Cut away with the ring: too thin to be a stone.
            if (s.a1 - s.a0 < 0.12 || !pose(X[s.cote], s.l, s.o * X[s.cote].o)) continue;
            gl.uniform4f(
              u(S, 'uS'),
              (s.a0 + s.a1) / 2,
              (s.a1 - s.a0) / 2,
              (G.r0 + G.r1) / 2,
              (G.r1 - G.r0) / 2,
            );
            gl.uniform3f(u(S, 'uO'), s.e, X.z, G.hp);
            tire();
          }
        }
      }
    },
  };
}
