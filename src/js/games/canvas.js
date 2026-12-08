/* ------------------------------------------------------------------ games */
/* Each game: make(ctx) -> { begin(), halt() }. ctx: stage, setScore, setInfo, finish, onSpace */

export function canvasSetup(stage) {
  stage.innerHTML = '<canvas></canvas>';
  const cv = stage.firstChild, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = stage.clientWidth, H = stage.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { cv, g, W, H };
}

