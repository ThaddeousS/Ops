// Cartoon look: a camera filter (Phaser 4 custom filter, WebGL only) that flattens texture
// detail into solid colour areas, makes colours bolder and softens jagged edges.
// Used by createScene, so it covers the editor, play mode, published levels and recorded runs.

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

let classes = null;
function defineClasses() {                                    // Phaser is a global set by loadPhaser, so the classes are made on first use
  const P = window.Phaser;
  class Toon extends P.Filters.Controller {
    constructor(camera) {
      super(camera, 'FilterToon');
      this.smoothing = 0.25;                                   // colour difference still averaged together (0..1); higher = flatter
      this.solid = 0.7;                                       // how strongly brightness snaps to bands (0..1)
      this.bands = 4;                                          // number of brightness bands
      this.soften = 0.6;                                       // edge softening (0..1)
      this.saturation = 1.18;                                  // colour boost
      this.spread = 1.5;                                         // spacing of the smoothing samples in pixels; wider = larger flat areas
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
