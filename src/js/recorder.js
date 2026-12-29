// Recorded runs: the player films themselves playing a feed game with the camera and microphone. The video
// is kept on their profile, where friends can watch it. Accounts only, server mode only.
// How long it may be and how many are kept depends on the player's plan (getLimits()); at the limit the player picks one to replace, or throws
// the new one away.
//
// Flow: "Recorded play" (under Tap to play on each slide) asks for the camera and mic, then starts a run with a
// round camera preview on the slide. The run is recorded from start to finish, stopping the moment it ends (on a result card); recording stops at the plan's length even
// if the run goes on. Then a dialog plays it back with Save / Throw away. Leaving the slide mid-run throws the
// recording away. The camera is switched off after every recording.
//
// What is filmed: every frame is drawn onto a canvas of our own (540 x 960) and recorded from there, with the mic.
//  - canvas games (def.canvas: Pictured, Match, Stack, Target; published levels: def.pubId): the game picture, with a round
//    camera bubble in the corner;
//  - games built from page elements (none in the feed since the built-in minigames went), which a browser can't film: the camera,
//    full size.
// Both get a banner with the game's name and live score, and the result card at the end.
import { shared } from './store/state.js';
import { GAMES } from './games/index.js';
import { ago, mk } from './feed.js';
import { gameIcon } from './games/icons.js';
import { api, apiBlob, apiUpload, getAccount, getLimits, store, storeMode } from './store/store.js';
import { toast } from './home/helpers.js';

const W = 540, H = 960, TAIL = 200;                   // output size; ms to let the last frame (the result card) reach the recording
const CAM_SVG = '<svg viewBox="0 0 24 24"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>';
export const recButtonHtml = `<button class="recplay" type="button">${CAM_SVG}<span>Recorded play</span></button>`;   // under Tap to play on each slide

let cam = null, camVid = null, armedS = null, armedVis = 'friends', run = null, bubble = null, pill = null;

// who may watch a recording (besides its owner): chosen before each recorded run, and changeable on your profile
export const VIS = [
  { id: 'private', label: 'Only me', desc: 'Only you can watch it, on your profile.' },
  { id: 'friends', label: 'Friends', desc: 'You and the players on your friends list.' },
  { id: 'public', label: 'Public', desc: 'Anyone: it can show up in Watch runs for every player.' },
];
const visLabel = id => (VIS.find(x => x.id === id) || VIS[1]).label;
// resolves to the chosen id, or null when cancelled
export function pickVisibility(current, title = 'Who can watch this run?', tag = 'Last used') {
  return new Promise(res => {
    const d = dialog(title), list = mk('div', 'rvis');
    const end = v => { removeEventListener('keydown', key, true); d.close(); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } };
    VIS.forEach(o => {
      const b = mk('button', 'rrow' + (o.id === current ? ' on' : '')); b.type = 'button';
      const t = mk('div', 'rtext'); t.append(mk('b', null, o.label), mk('small', null, o.desc));
      b.append(t); if (o.id === current && tag) b.appendChild(mk('span', 'rgo', tag));
      b.addEventListener('click', () => end(o.id));
      list.appendChild(b);
    });
    const btns = mk('div', 'cwbtns'), cancel = mk('button', 'cwb ghost', 'Cancel'); cancel.type = 'button';
    cancel.addEventListener('click', () => end(null)); btns.appendChild(cancel);
    addEventListener('keydown', key, true);
    d.card.append(mk('h2', null, title), list, btns);
    const first = list.querySelector('.on') || list.firstChild; first.focus();
  });
}

// can this browser record at all (camera, recorder, canvas capture), and is there a server to keep the video?
export const recAvailable = () => storeMode() === 'server' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  && typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function';

// a recording format this browser supports; without a mic, one without an audio codec (Safari refuses those with no sound)
const pickType = sound => (sound ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
  : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'])
  .find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
const clock = s => (s / 60 | 0) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function release() {                                 // camera and mic off, preview gone
  if (cam) cam.getTracks().forEach(t => t.stop());
  cam = null; camVid = null;
  if (bubble) bubble.remove(); if (pill) pill.remove();
  bubble = pill = null;
  armedS = null;
}

/* ---- camera and microphone. Asked for together first (one prompt on most browsers). If that fails, each is asked for
// on its own, with plain settings as a second try: a phone that refuses one of the settings, or a microphone that is
// blocked or busy, then still gets its own prompt, and the player is told which one is the problem. */
const gum = c => navigator.mediaDevices.getUserMedia(c);
const VIDEO = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, AUDIO = { echoCancellation: true, noiseSuppression: true };
async function one(kind, fancy) {                     // a stream with just the camera or just the mic; throws the last error
  try { return await gum({ [kind]: fancy }); }
  catch (e) {
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;   // blocked: asking again won't help
    return gum({ [kind]: true });
  }
}
const why = (e, what) => !e ? '' : e.name === 'NotAllowedError' || e.name === 'SecurityError'
  ? what + ' access is blocked for this site. Allow it in the browser\u2019s site settings (and, on a phone, in the system settings for the browser app), then try again.'
  : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No ' + what.toLowerCase() + ' was found on this device.'
  : e.name === 'NotReadableError' || e.name === 'AbortError' ? 'The ' + what.toLowerCase() + ' is being used by another app. Close it and try again.'
  : what + ' couldn\u2019t be started (' + e.name + ').';
async function getMedia() {
  if (!window.isSecureContext) { notice('Recording needs a secure page', 'Browsers only allow the camera on HTTPS pages (and localhost). Open the game from its https:// address.'); return null; }
  try { return await gum({ video: VIDEO, audio: AUDIO }); }
  catch (e) { console.warn('Camera and microphone request failed:', e.name, e.message); }
  let mic = null, micErr = null, camS = null, camErr = null;
  try { mic = await one('audio', AUDIO); } catch (e) { micErr = e; console.warn('Microphone request failed:', e.name, e.message); }
  try { camS = await one('video', VIDEO); } catch (e) { camErr = e; console.warn('Camera request failed:', e.name, e.message); }
  if (!camS) { if (mic) mic.getTracks().forEach(t => t.stop()); notice('Can\u2019t use the camera', why(camErr, 'Camera'), await details(camErr, 'camera')); return null; }
  if (!mic) {                                         // camera only: say why, and let them choose
    if (!await choose('Microphone unavailable', why(micErr, 'Microphone'), 'Record without sound', 'Cancel', await details(micErr, 'microphone'))) { camS.getTracks().forEach(t => t.stop()); return null; }
    return camS;
  }
  return new MediaStream([...camS.getVideoTracks(), ...mic.getAudioTracks()]);
}
// the technical side of a failure, shown small under the message so a screenshot tells what blocked it: the browser's
// error, the site's permission state, and whether the page's permission policy (Permissions-Policy header) allows it
async function details(e, name) {
  const bits = [e ? e.name + (e.message && e.message !== e.name ? ': ' + e.message : '') : ''];
  try { bits.push(name + ' permission: ' + (await navigator.permissions.query({ name })).state); } catch (x) {}
  try { const pol = document.permissionsPolicy || document.featurePolicy; if (pol && pol.allowsFeature) bits.push('page policy: ' + (pol.allowsFeature(name) ? 'allowed' : 'blocked')); } catch (x) {}
  return bits.filter(Boolean).join(' \u00b7 ');
}
function notice(title, text, small) { choose(title, text, 'OK', null, small); }
function choose(title, text, yes, no, small) {         // a small dialog; resolves true for the main button
  return new Promise(res => {
    const d = dialog(title), btns = mk('div', 'cwbtns'), y = mk('button', 'cwb main', yes); y.type = 'button';
    const end = v => { d.close(); res(v); };
    y.addEventListener('click', () => end(true)); btns.appendChild(y);
    if (no) { const n = mk('button', 'cwb', no); n.type = 'button'; n.addEventListener('click', () => end(false)); btns.appendChild(n); }
    d.card.append(mk('h2', null, title), mk('p', null, text));
    if (small) d.card.appendChild(mk('p', 'rdetail', small));
    d.card.appendChild(btns); y.focus();
  });
}

/* ---- the camera preview over the game: a round picture at the middle of the left edge, on every game. Only its button
// takes taps (the picture lets them through to the game): it minimizes the preview to a small tab at the edge, and brings
// it back. That only hides the preview: the camera stays on and in the video. */
let camMin = false;                                   // kept for the player's next recordings until the page is reloaded
const MIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function camBubble() {
  const box = mk('div', 'recbub'), face = mk('div', 'recface'), b = mk('button', 'recmin'); b.type = 'button';
  const mark = () => {
    box.classList.toggle('min', camMin); b.innerHTML = camMin ? CAM_SVG : MIN_SVG;   // static trusted markup
    b.title = camMin ? 'Show the camera preview' : 'Minimize the camera preview (it keeps recording)';
    b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', String(!camMin));
  };
  const flip = () => { camMin = !camMin; mark(); };
  // on the press, not the click: a finger already on the game (a drag, a held direction) means a second one makes no click
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); flip(); });
  b.addEventListener('mousedown', e => e.preventDefault());                    // no focus: Space and Enter stay the game's
  b.addEventListener('click', e => { e.stopPropagation(); if (e.detail === 0) flip(); });   // from the keyboard
  face.appendChild(camVid); box.append(face, b); mark();
  return box;
}

/* ---- the slide's "Recorded play" button: camera and mic on, then the feed starts the run (resolves true when ready) */
export async function recordedPlay(S) {
  if (!getAccount()) { toast('Log in on your profile to record your runs'); return false; }
  if (run) { toast('Finish the current recording first'); return false; }
  if (banned()) { notice('Recording is turned off', banText(3)); return false; }
  if (armedS === S && cam) return true;
  release();
  const stream = await getMedia();
  if (!stream) return false;
  const used = store.get('recVisibility'), vis = await pickVisibility(used || 'friends', undefined, used ? 'Last used' : '');   // asked once the camera is allowed
  if (!vis) { stream.getTracks().forEach(t => t.stop()); return false; }
  store.set('recVisibility', vis);
  if (shared.view !== 'feed' || shared.cur !== S || S.playing || run) { stream.getTracks().forEach(t => t.stop()); return false; }   // moved on while the browser asked
  cam = stream; armedS = S; armedVis = vis;
  camVid = document.createElement('video');
  camVid.muted = true; camVid.playsInline = true; camVid.setAttribute('playsinline', ''); camVid.srcObject = cam;
  camVid.play().catch(() => {});
  bubble = camBubble();
  pill = mk('div', 'recpill', 'Starting the camera\u2026');
  S.el.append(bubble);                                          // on the slide, not the card: on a wide screen it's beside the game, at the screen's edge
  S.el.querySelector('.card').append(pill);
  await new Promise(res => {                                  // the first camera picture, so the video doesn't open on a grey bubble
    if (camVid.readyState >= 2) return res();
    camVid.addEventListener('loadeddata', res, { once: true }); setTimeout(res, 1500);
  });
  return armedS === S && !!cam && shared.cur === S && !S.playing;
}

/* ---- hooks called by the feed slide */
export function recStart(S) {                          // a run starts
  if (armedS !== S || run || !cam) return;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), out = canvas.captureStream(30);
  cam.getAudioTracks().forEach(t => out.addTrack(t));
  const sound = out.getAudioTracks().length > 0, type = pickType(sound);
  let mr;
  try { mr = new MediaRecorder(out, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 1500000, ...(sound ? { audioBitsPerSecond: 96000 } : {}) }); }
  catch (e) {
    try { mr = new MediaRecorder(out); }                    // the browser's own default format
    catch (e2) { console.warn('MediaRecorder failed:', e.name, e.message, e2.name, e2.message); toast('This browser can\u2019t record video'); release(); return; }
  }
  const r = run = { S, mr, g, chunks: [], t0: performance.now(), at: performance.now(), phase: 'rec', end: null, label: null, secs: 0, max: getLimits().seconds, visibility: armedVis };
  mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
  mr.onstop = () => stopped(r);
  draw(r);                                                     // the first frame is ready before recording begins
  mr.start(1000);
  // the countdown before the run isn't filmed: it would use up the plan's seconds
  const hold = () => {
    const now = performance.now(), on = r.phase === 'rec' && !!S.el.querySelector('.gcount:not(.out)');
    if (on) { r.t0 += now - r.at; if (mr.state === 'recording') mr.pause(); } else if (mr.state === 'paused') mr.resume();
    r.at = now;
  };
  const frame = () => { hold(); if (r.phase === 'rec' || r.phase === 'tail') { draw(r); r.raf = requestAnimationFrame(frame); } };
  r.raf = requestAnimationFrame(frame);
  r.tick = setInterval(() => {
    const s = Math.min(r.max, (performance.now() - r.t0) / 1000);
    if (pill) pill.textContent = 'REC ' + clock(s) + ' / ' + clock(r.max);
    if (s >= r.max) stopRec(r);                                // the plan's cap: the run may go on, unfilmed
  }, 200);
  if (pill) { pill.classList.add('live'); pill.textContent = 'REC 0:00 / ' + clock(r.max); }
}
export function recFinish(S, res, label) {             // the run ended (res: the result shown on the slide)
  const r = run; if (!r || r.S !== S) return;
  r.label = label;
  if (r.phase === 'rec') { r.phase = 'tail'; r.end = { title: res.title || '', detail: res.detail || '' }; draw(r); setTimeout(() => stopRec(r), TAIL); }   // stops as the run ends, on the result card
  else if (r.phase === 'stopped') review(r);                 // it had already stopped at the plan's cap
}
export function recHalt(S) {                           // the slide stops (swiped away, left the feed, comments opened)
  if (armedS === S && !run) { release(); return; }
  const r = run; if (!r || r.S !== S) return;
  if (r.phase === 'rec') {                                   // the run didn't end: nothing worth keeping
    r.discard = true; stopRec(r); toast('Recording stopped \u2014 the run didn\u2019t finish');
  } else if (r.phase === 'tail') stopRec(r);
  else if (r.phase === 'stopped') review(r);
}

function stopRec(r) {
  if (r.phase !== 'rec' && r.phase !== 'tail') return;
  r.secs = Math.min(r.max, (performance.now() - r.t0) / 1000);
  if (!r.label) r.label = r.S.el.querySelector('.score').textContent;
  r.phase = 'stopping'; clearInterval(r.tick); cancelAnimationFrame(r.raf);
  try { r.mr.stop(); } catch (e) { stopped(r); }
}
function stopped(r) {
  if (r.phase === 'stopped' || r.phase === 'done') return;
  r.phase = 'stopped';
  if (r.discard) { run = null; release(); return; }
  if (pill) { pill.classList.remove('live'); pill.textContent = 'Recorded ' + clock(r.secs) + ' \u00b7 finish the run to save it'; }
  if (!r.S.playing) review(r);                               // otherwise when the run ends (recFinish / recHalt)
}

/* ---- drawing one frame of the video */
function drawCam(g, x, y, w, h) {                      // the camera, mirrored like a selfie, cropped to fill the box
  const v = camVid; if (!v || !v.videoWidth) { g.fillStyle = '#222'; g.fillRect(x, y, w, h); return; }
  const s = Math.max(w / v.videoWidth, h / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x + w / 2, y + h / 2); g.scale(-1, 1); g.drawImage(v, -dw / 2, -dh / 2, dw, dh);
  g.restore();
}
function wrapText(g, text, x, y, maxW, lh, maxLines) {
  const words = String(text).split(/\s+/); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); line = words[i]; if (++n >= maxLines) return; }
    else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}
function draw(r) {
  const g = r.g, S = r.S, def = S.def, filmGame = !!(def.pubId || def.canvas);
  const bg = g.createLinearGradient(0, 0, W * .6, H); bg.addColorStop(0, def.c1); bg.addColorStop(1, def.c2);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  if (filmGame) {
    const cv = S.ctx.stage.querySelector('canvas'), top = 96;
    if (cv && cv.width && cv.height) {                         // the game, as large as fits under the banner
      const s = Math.min(W / cv.width, (H - top) / cv.height), dw = cv.width * s, dh = cv.height * s;
      try { g.drawImage(cv, (W - dw) / 2, top + (H - top - dh) / 2, dw, dh); } catch (e) {}
    }
    const rad = 82, cx = 18 + rad, cy = H - 18 - rad;          // the camera bubble
    g.save(); g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip(); drawCam(g, cx - rad, cy - rad, rad * 2, rad * 2); g.restore();
    g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
  } else {
    drawCam(g, 0, 0, W, H);
    const shade = g.createLinearGradient(0, 0, 0, 260); shade.addColorStop(0, 'rgba(0,0,0,.55)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shade; g.fillRect(0, 0, W, 260);
  }
  // banner: game name and live score
  const score = S.el.querySelector('.score').textContent, info = S.el.querySelector('.info').textContent;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, 84);
  g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.textAlign = 'left'; g.font = '700 30px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillText(def.name.slice(0, 22), 22, 34);
  g.font = '500 20px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillStyle = 'rgba(255,255,255,.75)';
  g.fillText((getAccount() || {}).username || '', 22, 64);
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = '800 36px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillText(score, W - 22, 34);
  if (info && info.length < 24) { g.font = '500 20px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(info, W - 22, 64); }
  const s = Math.min(r.max, (performance.now() - r.t0) / 1000);   // recording dot and time
  g.fillStyle = '#ff3b4f'; g.beginPath(); g.arc(W - 74, 112, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif'; g.textAlign = 'left'; g.fillText(clock(s), W - 60, 113);
  if (r.end) {                                                 // the result, held for a moment at the end
    g.fillStyle = 'rgba(8,10,18,.72)'; g.fillRect(40, H / 2 - 120, W - 80, 220);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '800 44px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText(r.end.title.slice(0, 24), W / 2, H / 2 - 62);
    g.font = '500 24px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)';
    wrapText(g, r.end.detail, W / 2, H / 2 - 8, W - 130, 32, 3);
  }
}

/* ---- after recording: watch it, then save it or throw it away */
function dialog(label) {
  const back = mk('div', 'lkdlg recdlg'), card = mk('div', 'cwcard rcard');
  back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', label);
  back.appendChild(card); document.body.appendChild(back);
  return { back, card, close: () => back.remove() };
}
function videoEl(url) {
  const v = document.createElement('video');
  v.className = 'rvid'; v.controls = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.src = url;
  // Chrome's recordings don't store their length, so the player shows no length and can't seek: jump to the end once to find it
  v.addEventListener('loadedmetadata', () => {
    if (v.duration !== Infinity) return;
    v.currentTime = 1e7;
    v.addEventListener('timeupdate', function back() { v.removeEventListener('timeupdate', back); v.currentTime = 0; });
  });
  return v;
}
function review(r) {
  if (r.phase === 'done') return;
  r.phase = 'done'; run = null;
  const S = r.S; release();
  const type = (r.mr.mimeType || r.chunks[0] && r.chunks[0].type || 'video/webm');
  const blob = new Blob(r.chunks, { type });
  if (!blob.size) { toast('The recording came out empty \u2014 try again'); return; }
  const url = URL.createObjectURL(blob), meta = { game: S.def.name, score: r.label || '', duration: +r.secs.toFixed(1), visibility: r.visibility };
  const d = dialog('Your recorded run');
  const done = () => { URL.revokeObjectURL(url); d.close(); };
  const v = videoEl(url);
  const btns = mk('div', 'cwbtns'), save = mk('button', 'cwb main', 'Save to profile'), toss = mk('button', 'cwb', 'Throw away');
  save.type = toss.type = 'button';
  btns.append(save, toss);
  d.card.append(mk('h2', null, 'Your run'), mk('p', null, meta.game + (meta.score ? ' \u00b7 ' + meta.score : '') + ' \u00b7 ' + clock(meta.duration) + ' \u00b7 Visible to: ' + visLabel(meta.visibility)), v, btns);
  v.play().catch(() => {});
  toss.addEventListener('click', async () => {
    if (await confirmIn(d.card, 'Throw this recording away?', 'Throw away')) done();
  });
  save.addEventListener('click', async () => {
    save.disabled = toss.disabled = true; save.textContent = 'Saving\u2026';
    const ok = await saveFlow(d.card, blob, meta);
    if (ok) { done(); return; }
    save.disabled = toss.disabled = false; save.textContent = 'Save to profile';
  });
}
// a yes/no question shown inside the dialog card, in place of its buttons
function confirmIn(card, text, yes) {
  return new Promise(res => {
    const old = [...card.children], box = mk('div', 'rconfirm'), btns = mk('div', 'cwbtns');
    const y = mk('button', 'cwb main', yes), n = mk('button', 'cwb', 'Cancel'); y.type = n.type = 'button';
    old.forEach(c => { if (c.tagName !== 'VIDEO') c.style.display = 'none'; });
    btns.append(y, n); box.append(mk('p', null, text), btns); card.appendChild(box);
    const end = v => { box.remove(); old.forEach(c => { c.style.display = ''; }); res(v); };
    y.addEventListener('click', () => end(true)); n.addEventListener('click', () => end(false));
  });
}
// upload; at the limit, ask which stored run to replace first. true = saved (or thrown away from the picker)
async function saveFlow(card, blob, meta) {
  let replace = null;
  try {
    const mine = await api('GET', '/recordings'), kept = mine.recordings.filter(r => r.status !== 'rejected');   // rejected ones don't count
    if (!mine.canRecord) { recBanned = true; notice('Recording is turned off', banText(mine.maxStrikes)); return true; }
    if (kept.length >= mine.limit) {
      replace = await pickReplace(card, kept, mine.limit);
      if (replace === false) return true;                        // threw the new one away
      if (replace === null) return false;                        // went back
    }
  } catch (e) { toast(e.status ? e.message : 'Can\u2019t reach the server \u2014 try again'); return false; }
  const qs = new URLSearchParams({ game: meta.game, score: meta.score, duration: String(meta.duration), visibility: meta.visibility || 'friends', ...(replace ? { replace } : {}) });
  try { await apiUpload('/recordings?' + qs, blob); toast((replace ? 'Saved in place of your older run' : 'Saved to your profile') + ' \u2014 it\u2019s pending until it\u2019s been checked'); return true; }
  catch (e) {
    if (e.code === 'recording_banned') { recBanned = true; notice('Recording is turned off', e.message); return true; }
    if (e.code === 'limit' || e.code === 'no_such_recording') return saveFlow(card, blob, meta);   // changed meanwhile (another tab): ask again
    toast(e.status === 413 ? 'This recording is too large to save' : e.status ? e.message : 'Can\u2019t reach the server \u2014 try again');
    return false;
  }
}
// resolves to the id to replace, false to throw the new recording away, or null to go back
function pickReplace(card, list, limit) {
  return new Promise(res => {
    const old = [...card.children], box = mk('div', 'rpick');
    old.forEach(c => { c.style.display = 'none'; });
    box.append(mk('h2', null, 'Replace a run?'),
      mk('p', null, 'You can keep ' + limit + ' recorded run' + (limit === 1 ? '' : 's') + ' on your plan. Pick one to replace with the new recording.'));
    const end = v => { box.remove(); old.forEach(c => { c.style.display = ''; }); res(v); };
    list.forEach(rec => {
      const row = mk('button', 'rrow'); row.type = 'button';
      row.append(thumb(rec), recText(rec, true), mk('span', 'rgo', 'Replace'));
      row.addEventListener('click', () => end(rec.id));
      box.appendChild(row);
    });
    const btns = mk('div', 'cwbtns'), toss = mk('button', 'cwb', 'Throw away the new one'), back = mk('button', 'cwb ghost', 'Back');
    toss.type = back.type = 'button';
    toss.addEventListener('click', () => end(false)); back.addEventListener('click', () => end(null));
    btns.append(toss, back); box.appendChild(btns); card.appendChild(box);
  });
}

/* ---- recorded runs on profile pages */
function thumb(rec) {
  const d = GAMES.find(x => x.name === rec.game), th = mk('div', 'rth');
  th.innerHTML = gameIcon(d) + '<span class="rplay"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>';   // static trusted markup
  th.style.background = d ? `linear-gradient(160deg,${d.c1},${d.c2})` : 'linear-gradient(160deg,#0f3a5c,#2f8f5b)';
  return th;
}
function recText(rec, showVis) {
  const t = mk('div', 'rtext');
  t.append(mk('b', null, rec.game), mk('small', null, [rec.score, clock(rec.duration), ago(rec.created), showVis ? visLabel(rec.visibility) : ''].filter(Boolean).join(' \u00b7 ')));
  return t;
}
export async function playRecording(rec, who, own) {
  const d = dialog('Recorded run');
  const x = mk('button', 'rclose', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
  const status = mk('p', null, 'Loading\u2026');
  d.card.append(x, mk('h2', null, rec.game), mk('p', 'rsub', [who, rec.score, ago(rec.created)].filter(Boolean).join(' \u00b7 ')), status);
  if (!own) {                                         // someone else's run: it can be reported
    const rep = mk('button', 'cwb ghost rreport', 'Report'); rep.type = 'button';
    rep.addEventListener('click', async () => { if (await reportRun(rec)) close(); });
    d.card.appendChild(rep);
  }
  let url = null;
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = () => { removeEventListener('keydown', key, true); if (url) URL.revokeObjectURL(url); d.close(); };
  addEventListener('keydown', key, true);
  x.addEventListener('click', close);
  d.back.addEventListener('click', e => { if (e.target === d.back) close(); });
  try {
    const blob = await apiBlob('/recordings/' + encodeURIComponent(rec.id) + '/video');
    if (!d.back.isConnected) return;
    url = URL.createObjectURL(blob);
    const v = videoEl(url); status.replaceWith(v); v.play().catch(() => {});
  } catch (e) { status.textContent = e.status === 404 ? 'This recording isn\u2019t available any more.' : 'Couldn\u2019t load the video.'; }
}
// moderation status of one of your own runs, as shown on your profile
const STATUS = {
  pending: { cls: 'pending', text: 'Checking\u2026' },
  review: { cls: 'pending', text: 'Pending: a person will check it' },
  approved: { cls: 'ok', text: 'Approved' },
  rejected: { cls: 'bad', text: 'Rejected' },
};
const statusText = rec => rec.status === 'review' && rec.reason === 'reported' ? 'Hidden after reports: under review'
  : rec.status === 'rejected' ? (rec.reason === 'nudity' ? 'Rejected: nudity detected' : rec.reason === 'language' ? 'Rejected: bad language' : rec.reason === 'too_long' ? 'Rejected: longer than your plan allows' : rec.reason === 'unreadable' ? 'Rejected: the video couldn\u2019t be read' : 'Rejected by a reviewer')
  : (STATUS[rec.status] || STATUS.approved).text;
const banText = max => 'Recording is turned off for your account: ' + max + ' of your runs were removed by moderation.';
let recBanned = false;                                // learned from the server (the account at startup may be older)
const banned = () => recBanned || (getAccount() || {}).canRecord === false;

// the "Recorded runs" section. own: your profile (filled from the server, with status, visibility and Delete);
// otherwise p is a friend's profile (approved runs only, as the server sends them)
export function recordingsSection(p) {
  const own = !p, sec = mk('section', 'hsec'), head = mk('div', 'hrowhead'), h2 = mk('h2', null, own ? 'Your recorded runs' : p.username + '\u2019s recordings');
  const note = mk('div', 'rnote hide'), list = mk('div', 'slist rlist');
  head.appendChild(h2); sec.append(head, note, list);
  let poll = 0;
  const fill = (recs, st) => {
    list.textContent = '';
    if (own) {
      const counted = recs.filter(r => r.status !== 'rejected').length;
      h2.querySelector('small') || h2.appendChild(mk('small', 'hnote', ''));
      h2.querySelector('small').textContent = counted + ' of ' + st.limit;
      recBanned = !st.canRecord;
      note.classList.toggle('hide', !st.strikes);
      note.classList.toggle('bad', !st.canRecord);
      note.textContent = !st.canRecord ? banText(st.maxStrikes) : st.strikes + ' of your runs ' + (st.strikes === 1 ? 'was' : 'were') + ' removed by moderation. At ' + st.maxStrikes + ', recording is turned off for your account.';
    }
    if (!recs.length) {
      list.appendChild(mk('div', 'sempty', own ? (recAvailable() ? 'Tap Recorded play on a game in the feed to film a run (up to ' + getLimits().seconds + ' seconds). Others can watch it once it\u2019s been checked.' : 'Recording needs a browser with camera access.') : p.username + ' hasn\u2019t shared any recorded runs yet.'));
      return;
    }
    recs.forEach(rec => {
      const row = mk('div', 'rrow' + (own ? ' own' : '') + (rec.status === 'rejected' ? ' gone' : '')), open = mk('button', 'rmain'); open.type = 'button';
      const txt = recText(rec, own);
      if (own) { const s = STATUS[rec.status] || STATUS.approved; row.appendChild(mk('span', 'rstatus ' + s.cls, statusText(rec))); }   // bottom left of the card
      open.append(thumb(rec), txt);
      if (rec.status === 'rejected') open.disabled = true;                       // its video was deleted
      else open.addEventListener('click', () => playRecording(rec, own ? 'You' : p.username, own));
      row.appendChild(open);
      if (own) {
        const del = mk('button', 'fbtn ghost', 'Delete'); del.type = 'button';
        let armed = false, t = 0;
        del.addEventListener('click', async () => {
          if (!armed) { armed = true; del.textContent = 'Sure?'; del.classList.add('warn'); t = setTimeout(() => { armed = false; del.textContent = 'Delete'; del.classList.remove('warn'); }, 3000); return; }
          clearTimeout(t); del.disabled = true;
          try { await api('DELETE', '/recordings/' + encodeURIComponent(rec.id)); load(); }
          catch (e) { del.disabled = false; toast(e.status ? e.message : 'Can\u2019t reach the server'); }
        });
        if (rec.status !== 'rejected') {
          const vis = mk('button', 'fbtn ghost', visLabel(rec.visibility)); vis.type = 'button';   // change who can watch it
          vis.setAttribute('aria-label', 'Who can watch: ' + visLabel(rec.visibility) + '. Change');
          vis.addEventListener('click', async () => {
            const v = await pickVisibility(rec.visibility, 'Who can watch this run?', 'Current');
            if (!v || v === rec.visibility) return;
            try { await api('PUT', '/recordings/' + encodeURIComponent(rec.id), { visibility: v }); toast('Now visible to: ' + visLabel(v)); load(); }
            catch (e) { toast(e.status ? e.message : 'Can\u2019t reach the server'); }
          });
          row.appendChild(vis);
        }
        row.appendChild(del);
      }
      list.appendChild(row);
    });
    // still being checked: look again in a few seconds, while this page is showing
    clearTimeout(poll);
    if (own && recs.some(r => r.status === 'pending')) poll = setTimeout(() => { if (sec.isConnected) load(); }, 4000);
  };
  const load = () => api('GET', '/recordings').then(r => fill(r.recordings, r))
    .catch(() => { list.textContent = ''; list.appendChild(mk('div', 'sempty', 'Can\u2019t load your recordings right now.')); });
  if (own) { list.appendChild(mk('div', 'sempty', 'Loading\u2026')); load(); } else fill(p.recordings || [], {});
  return sec;
}

// reporting someone else's run: pick a reason, then the server counts it (3 reports from different players hide it
// until a person reviews it). Resolves true once reported.
const REPORT_REASONS = [
  { id: 'nudity', label: 'Nudity or sexual content' },
  { id: 'violence', label: 'Violence or dangerous acts' },
  { id: 'hate', label: 'Bullying, harassment or hate' },
  { id: 'other', label: 'Something else' },
];
export function reportRun(rec) {
  if (!getAccount()) { toast('Log in to report a run'); return Promise.resolve(false); }
  return new Promise(res => {
    const d = dialog('Report this run'), list = mk('div', 'rvis');
    const end = v => { removeEventListener('keydown', key, true); d.close(); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } };
    REPORT_REASONS.forEach(o => {
      const b = mk('button', 'rrow'); b.type = 'button';
      const t = mk('div', 'rtext'); t.appendChild(mk('b', null, o.label)); b.appendChild(t);
      b.addEventListener('click', async () => {
        list.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try { await api('POST', '/recordings/' + encodeURIComponent(rec.id) + '/report', { reason: o.id }); toast('Thanks for reporting it. We\u2019ll take a look.'); end(true); }
        catch (e) { list.querySelectorAll('button').forEach(x => { x.disabled = false; }); toast(e.status === 404 ? 'This run isn\u2019t available any more' : e.status ? e.message : 'Can\u2019t reach the server'); }
      });
      list.appendChild(b);
    });
    const btns = mk('div', 'cwbtns'), cancel = mk('button', 'cwb ghost', 'Cancel'); cancel.type = 'button';
    cancel.addEventListener('click', () => end(false)); btns.appendChild(cancel);
    addEventListener('keydown', key, true);
    d.card.append(mk('h2', null, 'Report this run'), mk('p', null, 'What\u2019s wrong with it?'), list, btns);
    list.firstChild.focus();
  });
}
