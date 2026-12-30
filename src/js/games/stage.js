// A feed game with ground along the bottom: its stage goes down to the screen's edge, under the home indicator, where other
// games' stop above it (.stage, feed.css). Returns that strip's height, px: the engine's opts.bottom, where only ground is drawn.
export function toBottom(stage) {
  stage.style.bottom = ''; const strip = parseFloat(getComputedStyle(stage).bottom) || 0;
  stage.style.bottom = '0'; return strip;
}
