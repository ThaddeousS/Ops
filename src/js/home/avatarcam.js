// Premium profile picture from the camera (the Edit profile page): takePicture() opens the camera in a round
// viewfinder; Take picture freezes the frame (front cameras are shown and kept mirrored, as people expect to see
// themselves), and the review dialog shows it in the round avatar with Discard and Publish. The photo goes to the
// server's safe image check at once (POST /api/avatar/check, server/src/avatars.js): Publish stays disabled with a
// spinner while it runs, then shows a green tick and turns on, or a red cross with the reason and stays off.
// Publish (POST /api/avatar) makes it the profile picture. Resolves with the new picture's id, or null.
import { mk } from '../feed.js';
import { api, apiUpload } from '../../store/store.js';

const OUT = 512;                                     // the photo sent: a 512 x 512 JPEG (the server makes it 320)
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';
const SPIN = '<span class="avspin" aria-hidden="true"></span>';
const WHY = {                                        // the check's reasons, in words
  nudity: 'It looks like it shows nudity.', suggestive: 'It looks too revealing.', unreadable: 'The picture couldn\u2019t be read.', refused: 'It didn\u2019t pass the check.'
};

// a dialog shell like the other small dialogs (.lkdlg / .cwcard); close() removes it
function dialog(label) {
  const back = mk('div', 'lkdlg avdlg'), card = mk('div', 'cwcard');
  back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', label);
  back.appendChild(card); document.body.appendChild(back);
  return { back, card, close: () => back.remove() };
}

// the camera: resolves with a canvas holding the square photo, or null (cancelled / no camera)
function camera() {
  return new Promise(done => {
    const d = dialog('Take a profile picture'), view = mk('div', 'avview'), video = mk('video'), note = mk('p', 'avnote', 'Starting the camera\u2026');
    video.playsInline = true; video.muted = true; video.autoplay = true; view.appendChild(video);
    const btns = mk('div', 'cwbtns'), shoot = mk('button', 'cwb main', 'Take picture'), cancel = mk('button', 'cwb', 'Cancel');
    shoot.type = cancel.type = 'button'; shoot.disabled = true; btns.append(shoot, cancel);
    d.card.append(mk('h2', null, 'Profile picture'), view, note, btns);
    let stream = null, mirror = true;
    const end = v => { if (stream) stream.getTracks().forEach(t => t.stop()); removeEventListener('keydown', key, true); d.close(); done(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
    addEventListener('keydown', key, true);
    cancel.addEventListener('click', () => end(null));
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { note.textContent = 'This browser can\u2019t use a camera here.'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false }).then(s => {
      if (!d.back.isConnected) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s;
      const set = (s.getVideoTracks()[0] && s.getVideoTracks()[0].getSettings) ? s.getVideoTracks()[0].getSettings() : {};
      mirror = set.facingMode !== 'environment'; view.classList.toggle('mirror', mirror);
      video.addEventListener('loadeddata', () => { note.textContent = 'Centre your face in the circle.'; shoot.disabled = false; shoot.focus(); }, { once: true });
    }, e => {
      console.warn('Profile picture camera:', e);
      note.textContent = e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera for this site and try again.' : 'Couldn\u2019t start the camera.';
    });
    shoot.addEventListener('click', () => {
      const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
      const s = Math.min(w, h), cv = document.createElement('canvas'); cv.width = cv.height = OUT;
      const g = cv.getContext('2d');
      if (mirror) { g.translate(OUT, 0); g.scale(-1, 1); }                         // keep it as it was seen
      g.drawImage(video, (w - s) / 2, (h - s) / 2, s, s, 0, 0, OUT, OUT);
      end(cv);
    });
  });
}

// the review: preview, check, Discard / Publish (and Retake). Resolves with the published id, 'retake' or null
function review(cv) {
  return new Promise(done => {
    const d = dialog('Your new profile picture'), view = mk('div', 'avview shot'), img = mk('img');
    img.alt = 'Your new profile picture'; img.src = cv.toDataURL('image/jpeg', .9); view.appendChild(img);
    const status = mk('p', 'avnote', 'Checking your picture\u2026');
    const btns = mk('div', 'cwbtns'), pub = mk('button', 'cwb main avpub'), discard = mk('button', 'cwb', 'Discard'), retake = mk('button', 'cwb', 'Retake');
    pub.type = discard.type = retake.type = 'button'; retake.hidden = true;
    const state = (s, text) => {                                                  // checking / ok / no / publishing
      pub.className = 'cwb main avpub ' + s;
      pub.innerHTML = (s === 'checking' || s === 'publishing' ? SPIN : s === 'ok' ? TICK : CROSS) + '<span>' + (s === 'publishing' ? 'Publishing\u2026' : 'Publish') + '</span>';   // static trusted markup
      pub.disabled = s !== 'ok';
      pub.setAttribute('aria-label', s === 'ok' ? 'Publish: the picture passed the check' : s === 'no' ? 'Publish: not allowed, the picture didn\u2019t pass' : 'Publish: checking the picture');
      if (text != null) status.textContent = text;
      status.className = 'avnote ' + s;
    };
    state('checking');
    btns.append(pub, retake, discard);
    d.card.append(mk('h2', null, 'Use this picture?'), view, status, btns);
    let id = null, done1 = false;
    const end = v => { if (done1) return; done1 = true; removeEventListener('keydown', key, true); d.close(); done(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
    addEventListener('keydown', key, true);
    discard.addEventListener('click', () => end(null));
    retake.addEventListener('click', () => end('retake'));
    cv.toBlob(blob => {
      if (!blob) { state('no', WHY.unreadable); retake.hidden = false; return; }
      apiUpload('/avatar/check', blob).then(r => {
        if (done1) return;
        if (r && r.ok && r.id) { id = r.id; state('ok', 'Looks good! Publish it to use it as your profile picture.'); pub.focus(); }
        else { state('no', 'This picture can\u2019t be used. ' + (WHY[r && r.reason] || WHY.refused)); retake.hidden = false; }
      }, e => { if (done1) return; state('no', e.status ? e.message : 'Can\u2019t reach the server. Try again in a moment.'); retake.hidden = false; });
    }, 'image/jpeg', .9);
    pub.addEventListener('click', () => {
      if (!id) return;
      state('publishing');
      api('POST', '/avatar', { id }).then(r => end(r.avatar), e => { state('no', e.status ? e.message : 'Can\u2019t reach the server. Try again in a moment.'); retake.hidden = false; });
    });
  });
}

export async function takePicture() {
  for (;;) {
    const cv = await camera(); if (!cv) return null;
    const r = await review(cv);
    if (r !== 'retake') return r;
  }
}
