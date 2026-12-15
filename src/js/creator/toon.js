// Cartoon look: a camera filter (Phaser 4 custom filter, WebGL only) that flattens texture
// detail into solid colour areas, makes colours bolder and softens jagged edges.
// Used by createScene, so it covers the editor, play mode, published levels and recorded runs; and, through
// toonCanvas (the same shader in a plain WebGL pass), by games drawn on a 2D canvas (none at the moment).

// 1. Edge-preserving smoothing (a small bilateral filter): each pixel is averaged only with
//    neighbours of a similar colour, so speckled pixel-art texture turns into flat fills while
//    outlines and thin lines (the stick figure) stay put.
// 2. Solid colour: a little more saturation, and brightness pulled towards a few soft bands.
// 3. Soft edges: where colour or alpha changes sharply, blend a little with the neighbours,
//    which rounds off pixel stair-steps and gives silhouettes an anti-aliased rim.
// The input is premultiplied alpha; colour work is done on un-premultiplied values.
const FRAG = [
  '#pragma phaserTemplate(shaderName)',
  'precision mediump float;',
  'uniform sampler2D uMainSampler;',
  'uniform vec2 resolution;',
  'uniform float smoothing;',
  'uniform float solid;',
  'uniform float bands;',
  'uniform float soften;',
  'uniform float saturation;',
  'uniform float spread;',
  'varying vec2 outTexCoord;',
  'vec3 unpm(vec4 c) { return c.a > 0.002 ? c.rgb / c.a : vec3(0.0); }',
  'vec3 rgb2hsv(vec3 c) {',
  '  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);',
  '  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));',
  '  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));',
  '  float d = q.x - min(q.w, q.y);',
  '  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1.0e-5)), d / (q.x + 1.0e-5), q.x);',
  '}',
  'vec3 hsv2rgb(vec3 c) {',
  '  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);',
  '  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);',
  '}',
  'void main() {',
  '  vec2 px = 1.0 / resolution;',
  '  vec4 c0 = texture2D(uMainSampler, outTexCoord);',
  '  vec3 u0 = unpm(c0);',
  '  vec4 sum = vec4(0.0);',
  '  float wsum = 0.0;',
  '  float k = 0.5 / (smoothing * smoothing);',
  // a diamond of 13 samples (|x| + |y| <= 2): the reach of the old 5 x 5 square at about half the reads
  '  for (int y = -2; y <= 2; y++) {',
  '    for (int x = -2; x <= 2; x++) {',
  '      if (abs(float(x)) + abs(float(y)) > 2.5) continue;',
  '      vec4 c = texture2D(uMainSampler, outTexCoord + vec2(float(x), float(y)) * px * spread);',
  '      vec3 dc = unpm(c) - u0;',
  '      float d = dot(dc, dc) + 4.0 * (c.a - c0.a) * (c.a - c0.a);',
  '      float w = exp(-d * k);',
  '      sum += c * w;',
  '      wsum += w;',
  '    }',
  '  }',
  '  vec4 col = sum / wsum;',
  // soft edges: how different the 4 neighbours are from this pixel
  '  vec4 n1 = texture2D(uMainSampler, outTexCoord + vec2(px.x, 0.0));',
  '  vec4 n2 = texture2D(uMainSampler, outTexCoord - vec2(px.x, 0.0));',
  '  vec4 n3 = texture2D(uMainSampler, outTexCoord + vec2(0.0, px.y));',
  '  vec4 n4 = texture2D(uMainSampler, outTexCoord - vec2(0.0, px.y));',
  '  vec4 avg = (n1 + n2 + n3 + n4 + c0 * 2.0) / 6.0;',
  '  float edge = length(n1 - n2) + length(n3 - n4);',
  '  col = mix(col, avg, soften * smoothstep(0.15, 0.6, edge));',
  // solid colour
  '  float a = col.a;',
  '  if (a < 0.002) { gl_FragColor = vec4(0.0); return; }',
  '  vec3 hsv = rgb2hsv(col.rgb / a);',
  '  hsv.y = clamp(hsv.y * saturation, 0.0, 1.0);',
  '  float v = hsv.z * bands;',
  '  float vb = (floor(v) + smoothstep(0.3, 0.7, fract(v))) / bands;',
  '  hsv.z = mix(hsv.z, vb, solid);',
  '  gl_FragColor = vec4(hsv2rgb(hsv) * a, a);',
  '}',
].join('\n');

// the look's settings, shared by the Phaser filter and toonCanvas
export const TOON = {
  smoothing: 0.25,                                              // colour difference still averaged together (0..1); higher = flatter
  solid: 0.7,                                                   // how strongly brightness snaps to bands (0..1)
  bands: 4,                                                     // number of brightness bands
  soften: 0.6,                                                  // edge softening (0..1)
  saturation: 1.18,                                             // colour boost
  spread: 1.5                                                   // spacing of the smoothing samples in CSS px (times the density); wider = larger flat areas
};

let classes = null;
function defineClasses() {                                    // Phaser is a global set by loadPhaser, so the classes are made on first use
  const P = window.Phaser;
  class Toon extends P.Filters.Controller {
    constructor(camera) {
      super(camera, 'FilterToon');
      Object.assign(this, TOON);                               // createScene multiplies spread by its density K
    }
  }
  class FilterToon extends P.Renderer.WebGL.RenderNodes.BaseFilterShader {
    constructor(manager) { super('FilterToon', manager, null, FRAG); }
    setupUniforms(c, dc) {
      const pm = this.programManager;
      pm.setUniform('resolution', [dc.width, dc.height]);
      pm.setUniform('smoothing', c.smoothing);
      pm.setUniform('solid', c.solid);
      pm.setUniform('bands', c.bands);
      pm.setUniform('soften', c.soften);
      pm.setUniform('saturation', c.saturation);
      pm.setUniform('spread', c.spread);
    }
  }
  return { Toon, FilterToon };
}

// Adds the cartoon filter to a camera; returns its controller, or null when there is no WebGL (Canvas renderer: no filters).
export function addToon(scene, camera) {
  const r = scene.sys.renderer;
  if (!r || r.type !== window.Phaser.WEBGL || !r.renderNodes || !camera.filters) return null;
  try {
    classes = classes || defineClasses();
    if (!r.renderNodes.hasNode('FilterToon')) r.renderNodes.addNodeConstructor('FilterToon', classes.FilterToon);
    return camera.filters.internal.add(new classes.Toon(camera));
  } catch (e) { console.warn('cartoon filter unavailable', e); return null; }
}

// The same cartoon look for a game drawn on a 2D canvas: toonCanvas(src) makes a WebGL canvas to show instead of src;
// render(density) copies src into a texture and draws it through the toon shader (spread times density, the
// canvas's device px per CSS px, as createScene does with K). preserveDrawingBuffer so recorded runs can copy it.
// Returns null without WebGL (then show src as it is).
export function toonCanvas(src) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type, code) => { const o = gl.createShader(type); gl.shaderSource(o, code); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 pos; varying vec2 outTexCoord; void main() { outTexCoord = pos * 0.5 + 0.5; gl_Position = vec4(pos, 0.0, 1.0); }'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG.replace(/^#pragma.*\n/, '')));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('cartoon filter unavailable', e); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'pos'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);   // the shader expects premultiplied alpha
  const u = n => gl.getUniformLocation(prog, n);
  gl.uniform1i(u('uMainSampler'), 0);
  return {
    canvas,
    render(density = 1) {
      if (!src.width || !src.height || gl.isContextLost()) return;
      if (canvas.width !== src.width || canvas.height !== src.height) { canvas.width = src.width; canvas.height = src.height; }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.uniform2f(u('resolution'), canvas.width, canvas.height);
      ['smoothing', 'solid', 'bands', 'soften', 'saturation'].forEach(n => gl.uniform1f(u(n), TOON[n]));
      gl.uniform1f(u('spread'), TOON.spread * density);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  };
}
