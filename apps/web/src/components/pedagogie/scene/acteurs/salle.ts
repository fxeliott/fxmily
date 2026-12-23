/**
 * One room, from his first answer to the door of the written course: a screen of light at the end of a dark, polished floor.
 * Everything is computed, nothing is an image: the floor reflects the screen as a rough floor does (the blur grows with the
 * distance to it), so the light he sees is the light the screen gives.
 *
 * One pass, no texture, one canvas ; it paints an image only when something moved. Without a graphics card, or once it is
 * lost, `null`: the page draws its plain room (`fx-av-secours`), same places, same moves.
 */

/** What one image needs, in pixels of the page. `[left, top, right, bottom]` for a box. */
export type Boite = readonly [number, number, number, number];
export interface ImageDeLaSalle {
  readonly largeur: number;
  readonly hauteur: number;
  /** Where the floor begins, where the eye stands, how far it sees, the middle of its sight. */
  readonly sol: number;
  readonly horizon: number;
  readonly focale: number;
  readonly milieu: number;
  /** The breath of the light that is still open. */
  readonly temps: number;
  /** How far the line of the screen has gone, from 0 to 1. */
  readonly part: number;
  /** How lit: the screen, the door, the whole room. */
  readonly ecran: number;
  readonly porte: number;
  readonly nuit: number;
  readonly coin: number;
  /** Where a second part begins on the line, 0 without one ; the passage the course no longer teaches. */
  readonly coupe: number;
  readonly saut: readonly [number, number];
  readonly A: Boite;
  readonly B: Boite;
  /** His answers, on the floor: across, how deep, how much it is still landing, how lit. */
  readonly reperes: readonly Boite[];
}

export interface Peintre {
  /** `densite`: pixels of the drawing for one of the page. False: the same image as before, nothing painted. */
  readonly peins: (v: ImageDeLaSalle, densite: number) => boolean;
  /** Gives the graphics card back at once, never at the next cleaning of the browser. */
  readonly finir: () => void;
}

/** A before-test holds six questions at most (`banques.ts`). */
export const REPERES_MAX = 6;

const SOMMETS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const COULEURS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uRes; uniform float uDpr, uYb, uYh, uF, uCx, uT, uP, uIA, uIB, uNuit, uCoin, uClair, uCoupe;
uniform vec4 uA, uB, uM[${REPERES_MAX}]; uniform vec2 uSaut; uniform vec3 uSol;
float erf_(float x){ float s = sign(x); x = abs(x); float t = 1./(1.+.3275911*x); return s*(1.-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*exp(-x*x)); }
float bande(float v, float a, float b, float s){ s *= 1.4142; return .5*(erf_((v-a)/s)-erf_((v-b)/s)); }
float ha(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float no(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(ha(i), ha(i+vec2(1,0)), f.x), mix(ha(i+vec2(0,1)), ha(i+vec2(1,1)), f.x), f.y); }
float boite(vec2 p, vec4 r, float c){ vec2 d = abs(p-(r.xy+r.zw)*.5)-(r.zw-r.xy)*.5+c; return length(max(d, 0.))+min(max(d.x, d.y), 0.)-c; }
const float Y0 = .70;                                      // where the line of time stands on the screen
const vec3 BLEU = vec3(.145,.39,.98), CIEL = vec3(.50,.70,1.);
float xp(float p){ return .07+.86*p; }
/* What the screen shows: the line of the video. Behind the light, what he has seen, one clean line ; ahead, what is open. */
vec3 image(vec2 u, vec2 t){
  float x = u.x, px = xp(uP), a = t.x/t.y;
  vec3 c = mix(vec3(.010,.022,.060), vec3(.018,.052,.150), smoothstep(0., 1., u.y));
  c += vec3(.02,.075,.25)*exp(-pow((u.y-Y0)*2.5, 2.));
  c += vec3(.03,.10,.34)*exp(-length(vec2((x-px)*a, u.y-Y0))*2.3)*1.1;
  float bords = smoothstep(.0,.07,x)*smoothstep(1.,.93,x), l = 0., h1 = 1./t.y;
  float dy = u.y-Y0, vu = smoothstep(px+.004, px-.004, x);
  float saut = uSaut.y > uSaut.x ? smoothstep(xp(uSaut.x)-.003, xp(uSaut.x)+.003, x)*smoothstep(xp(uSaut.y)+.003, xp(uSaut.y)-.003, x) : 0.;
  float coupe = uCoupe > 0. ? smoothstep(.006,.012,abs(x-xp(uCoupe))) : 1.;
  float w = max(1.15*h1, .0046);
  l += vu*(exp(-dy*dy/(w*w))*1.5 + exp(-abs(dy)*26.)*.20);
  float v = clamp((x-px)/max(1.-px, .02), 0., 1.);
  for (int i = 0; i < 13; i++){ float k = (float(i)-4.)/8., ph = float(i)*1.7;
    float y = -k*.30*pow(v, 1.55) + (.020*sin(x*5.2+ph+uT*.55)+.012*sin(x*9.7-ph*1.3-uT*.4))*v;
    float e = (dy-y)/max(.9*h1, .0021+.0012*v); l += (1.-vu)*exp(-e*e)*(i == 4 ? 1.05 : .34/(1.+2.2*v))*(1.-.45*v); }
  l += (1.-vu)*exp(-abs(dy)*22.)*.16*(1.-v);
  l *= bords*coupe*mix(1., .16, saut);
  c += l*mix(CIEL, vec3(1.), .62);
  vec2 q = vec2((x-px)*a, dy); float r = length(q);
  c += vec3(1.)*exp(-r*r/(.00042+1.4*h1*h1))*2.2 + CIEL*exp(-r*20.)*.75 + BLEU*exp(-r*6.5)*.42;
  return c;
}
vec3 porte(vec2 u){ float c = 1.-abs(u.x-.5)*2.; return mix(vec3(.34,.62,1.5), vec3(1.7,2.1,2.8), smoothstep(-.1,1.05,u.y)*(.55+.45*smoothstep(0.,.8,c)))*(.80+.35*smoothstep(0.,.5,c)); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr-gl_FragCoord.y)/uDpr; vec2 tA = uA.zw-uA.xy, tB = max(uB.zw-uB.xy, vec2(1.));
  vec3 lum = vec3(0.), moyA = vec3(.040,.115,.36)*uIA, moyB = vec3(.50,.70,1.)*uIB; float sol = 0., joint = 0., rep = 0.;
  if (p.y > uYb){                                          // the floor
    float he = uYb-uYh, s = he/(p.y-uYh), d = (1.-s)*uF; vec2 q = vec2((p.x-uCx)*s, d);
    float tang = he/(s*uF), g = tang/sqrt(1.+tang*tang), n = no(q*vec2(.055,.075)*(340./tA.x))*.6+no(q*.21*(340./tA.x))*.4;
    float fr = .055+.945*pow(1.-g, 5.); sol = 1.;
    float ry = 2.*uYb-p.y, ru = .085+.075*n, sy = .8+ru*d*1.35, sx = .8+ru*d*max(g, .2)*1.15;
    float xA = bande(p.x, uA.x, uA.z, sx);
    lum += moyA*xA*bande(ry, uA.y, uA.w, sy)*1.35;
    float yl = uA.y+Y0*tA.y, bx = uA.x+xp(uP)*tA.x, yy = (ry-yl)/(sy*1.25+1.5);
    lum += uIA*xA*exp(-yy*yy)*(5.2/(sy+3.2))*mix(CIEL, vec3(1.), .3)*(p.x < bx ? 1. : mix(1., .25, clamp((p.x-bx)/(uA.z-bx+1.), 0., 1.)));
    float bb = (p.x-bx)/(sx*1.5+5.); lum += uIA*exp(-bb*bb)*exp(-yy*yy*.55)*(13./(sy+7.))*mix(CIEL, vec3(1.), .5);
    lum += moyB*bande(p.x, uB.x, uB.z, sx)*bande(ry, uB.y, uB.w, sy)*1.05;
    lum *= fr*3.4*(.86+.28*n);
    vec2 cA = vec2(max(abs(q.x-((uA.x+uA.z)*.5-uCx))-tA.x*.42, 0.), d), cB = vec2(max(abs(q.x-((uB.x+uB.z)*.5-uCx))-tB.x*.4, 0.), d);
    lum += moyA*.34*exp(-dot(cA, cA)/(tA.x*tA.x*.20)) + moyB*.13*exp(-dot(cB, cB)/(tB.y*tB.y*.55));
    // What one pixel covers of the floor, worked out: a derivative read inside a branch is anything on a real card.
    float px = s/uDpr, fuite = (p.x-uCx)*s*s/he/uDpr, loin = uF*s*s/he/uDpr;
    float L = tA.x*.5; vec2 gr = abs(fract(q/L+.5)-.5)*L, fw = vec2(px+abs(fuite), loin); joint = max(1.-smoothstep(.4, 1.3, gr.x/fw.x), 1.-smoothstep(.4, 1.3, gr.y/fw.y))*smoothstep(1.9, .5, length(q)/tA.x);
    lum *= 1.-.42*joint; lum += joint*.012;
    for (int i = 0; i < ${REPERES_MAX}; i++){ vec4 m = uM[i]; if (m.w <= .001) continue; float r = tA.x*.050*(1.+.55*m.z), dd = length(q-m.xy);
      vec2 v = (q-m.xy)/max(dd, 1e-3); float f = abs(v.x)*px+abs(v.y*loin-v.x*fuite);
      float an = 1.-smoothstep(.2, 1.4, abs(dd-r)/f-.35), pl = 1.-smoothstep(-.8, .8, (dd-r*.30)/f);
      rep += m.w*(an*mix(1.15, .7, m.z) + pl*1.1*smoothstep(.3, .75, m.w) + .30*exp(-dd/(r*1.25))); }
  }
  float dA = boite(p, uA, uCoin), dB = boite(p, uB, uCoin*.8), aA = clamp(.5-dA*uDpr, 0., 1.), aB = clamp(.5-dB*uDpr, 0., 1.)*step(.001, uB.w-uB.y);
  float air = p.y > uYb ? .30*exp(-(p.y-uYb)/(tA.y*.35)) : 1.;
  vec3 brume = air*(moyA*(.32*exp(-max(dA, 0.)/(tA.x*.055))+.30*exp(-max(dA, 0.)/(tA.x*.30))) + moyB*(.20*exp(-max(dB, 0.)/(tB.y*.07))+.10*exp(-max(dB, 0.)/(tB.y*.42))));
  lum = (lum+brume)*uNuit; rep *= uNuit;
  vec2 uv = (p-uA.xy)/tA; vec3 im = image(clamp(uv, 0., 1.), tA), pB = porte(clamp((p-uB.xy)/tB, 0., 1.)); vec3 c;
  if (uClair < .5){
    c = uSol+lum*1.15+rep*vec3(.92,.96,1.);
    float bA = 1.-smoothstep(0., 1.2, abs(dA+.6)), bB = 1.-smoothstep(0., 1.2, abs(dB+.6));
    c = mix(c, im*uIA+vec3(.012,.016,.028)*(1.-uIA), aA*max(uIA, .92)); c += bA*vec3(.11,.17,.32)*(.45+.55*uIA)*uNuit;
    c = mix(c, pB*uIB+vec3(.014,.017,.026), aB); c += bB*vec3(.13,.17,.27)*(1.-uIB)*step(1.5, tB.x);
    c = 1.-exp(-c*1.22);
  } else {
    float k = 1.-exp(-dot(lum, vec3(.25,.45,.95))*1.9);
    c = uSol*mix(vec3(1.), vec3(.40,.60,1.), k*.94); c -= sol*joint*.022; c = mix(c, vec3(.08,.27,.80), clamp(rep, 0., 1.)*.95); c *= uNuit;
    vec3 ic = mix(vec3(.055,.18,.60), vec3(.12,.36,.94), smoothstep(0.,1.,uv.y))+im*vec3(.80,.72,.5);
    c = mix(c, mix(vec3(.80,.83,.89), 1.-exp(-ic*1.35), uIA), aA); c = mix(c, mix(vec3(.80,.84,.91), mix(vec3(.16,.42,.98), vec3(.56,.77,1.), clamp((p.y-uB.y)/tB.y, 0., 1.)), uIB), aB);
  }
  o = vec4(c+(ha(gl_FragCoord.xy*.731)-.5)/170., 1.);
}`;

/** The ground of the page in each theme (`--fx-sol`), from 0 to 1: the room has no edge. */
const SOL = { sombre: [0, 0, 0], clair: [0.961, 0.961, 0.969] } as const;
const arrondi = (x: number) => Math.round(x * 1e4) / 1e4;

export function creerPeintre(toile: HTMLCanvasElement, clair: () => boolean): Peintre | null {
  // A drawing done by the processor would take the page with it: the plain room is better than a slow one.
  const gl = toile.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  const rendre = () => {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    toile.width = 0;
    toile.height = 0;
  };
  const programme = gl.createProgram();
  for (const [type, texte] of [
    [gl.VERTEX_SHADER, SOMMETS],
    [gl.FRAGMENT_SHADER, COULEURS],
  ] as const) {
    const s = gl.createShader(type);
    if (!s) return (rendre(), null);
    gl.shaderSource(s, texte);
    gl.compileShader(s);
    gl.attachShader(programme, s);
  }
  gl.linkProgram(programme);
  if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) return (rendre(), null);
  gl.useProgram(programme);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(programme, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const lieux = new Map<string, WebGLUniformLocation | null>();
  const u = (nom: string) => {
    if (!lieux.has(nom)) lieux.set(nom, gl.getUniformLocation(programme, nom));
    return lieux.get(nom)!;
  };
  let derniere = '';
  return {
    peins(v, densite) {
      const theme = clair();
      const signe = JSON.stringify([v, densite, theme], (_, x: unknown) =>
        typeof x === 'number' ? arrondi(x) : x,
      );
      if (signe === derniere || gl.isContextLost()) return false;
      derniere = signe;
      const [w, h] = [Math.round(v.largeur * densite), Math.round(v.hauteur * densite)];
      if (toile.width !== w || toile.height !== h) {
        toile.width = w;
        toile.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u('uRes'), v.largeur, v.hauteur);
      gl.uniform3fv(u('uSol'), SOL[theme ? 'clair' : 'sombre']);
      const nombres = {
        uDpr: densite, uClair: theme ? 1 : 0, uYb: v.sol, uYh: v.horizon, uF: v.focale, uCx: v.milieu, uT: v.temps,
        uP: v.part, uIA: v.ecran, uIB: v.porte, uNuit: v.nuit, uCoin: v.coin, uCoupe: v.coupe,
      }; // prettier-ignore
      for (const [nom, x] of Object.entries(nombres)) gl.uniform1f(u(nom), x);
      gl.uniform4fv(u('uA'), v.A);
      gl.uniform4fv(u('uB'), v.B);
      gl.uniform2fv(u('uSaut'), v.saut);
      const M = new Float32Array(4 * REPERES_MAX);
      v.reperes.slice(0, REPERES_MAX).forEach((r, i) => M.set(r, 4 * i));
      gl.uniform4fv(u('uM[0]'), M);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    finir: rendre,
  };
}
