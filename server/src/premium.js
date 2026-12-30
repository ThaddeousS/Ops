// Premium things in a creation that only players on a paid plan may publish: a platformer or maze level's materials,
// oil, collectables, balls and enemy skins; a premium gallery picture or searched web picture as a Pictured puzzle's picture or a Sticker Spot background; a Pairs game's premium card back; a premium music track; and
// Use Images in the other puzzle and reflex games. The creators' side is src/js/games/premium.js, with the lists in
// games/data.js, pictured/pictures-data.js, pairs/logic.js and sfx.js (premium: true): keep them in step (server/test/billing.test.js compares them).
const TEX = { gold: 'Gold', lava: 'Lava', marble: 'Marble', neon: 'Neon' };
const LIQUID = { oil: 'Oil' };
const COLLECT = { ruby: 'Ruby', crown: 'Crown' };
const BALL = { bowling: 'Bowling ball', tennis: 'Tennis ball' };
const ENEMY = { jump: { 3: 'Lava', 4: 'Royal' }, walk: { 3: 'Robo', 4: 'Royal' }, static: { 3: 'Gold', 4: 'Void' } };
const PICTURE = { galaxy: 'Alien Galaxy', deepsea: 'Deep Sea', volcano: 'Volcano Island' };
const CARD_BACK = { royal: 'Royal', stardust: 'Stardust', dragon: 'Dragon', koi: 'Koi Pond', neon: 'Neon' };
const MUSIC = { stick_arr: 'I Got a Stick', mesmerizing_galaxy: 'Mesmerizing Galaxy', brain_dance: 'Brain Dance', cloud_dancer: 'Cloud Dancer', funin_and_sunin: 'Funin and Sunin', metalmania: 'Metalmania' };
const WEB_PIC = /^w[0-9a-f]{16}$/;                         // a searched picture's id (pictures.js)
const has = (t, k) => (Object.hasOwn(t, String(k)) ? t[String(k)] : null);

// Map of key -> label for the premium things a record uses
function premiumIn(rec) {
  const out = new Map(), add = (key, label) => { if (label) out.set(key, label); };
  for (const o of (rec && Array.isArray(rec.level) ? rec.level : [])) {
    if (!o || typeof o !== 'object') continue;
    if (o.kind === 'floor' || o.kind === 'wall' || o.kind === 'triangle') add('tex:' + o.tex, has(TEX, o.tex));
    else if (o.kind === 'liquid') add('liquid:' + o.tex, has(LIQUID, o.tex));
    else if (o.kind === 'collectable') add('collectable:' + o.ctype, has(COLLECT, o.ctype));
    else if (o.kind === 'ball') add('ball:' + o.btype, has(BALL, o.btype));
    else if (o.kind === 'enemy') { const type = o.type || 'walk', l = has(ENEMY, type), n = l && has(l, o.skin); add('enemy:' + type + ':' + o.skin, n && n + ' enemy'); }
  }
  if (rec && (rec.mode === 'pictured' || rec.mode === 'stickers')) {
    const label = has(PICTURE, rec.pic);
    if (WEB_PIC.test(rec.pic)) add('pic:' + rec.pic, 'Web picture'); else add('pic:' + rec.pic, label && label + ' picture');
  }
  if (rec && rec.mode !== 'pictured' && rec.useImgs === true && Object.keys(rec).some((k) => /^img\d+$/.test(k) && rec[k])) add('images', 'Use Images');   // one key: a game that has them may swap its pictures
  if (rec && rec.mode === 'pairs') { const label = has(CARD_BACK, rec.back); add('back:' + rec.back, label && label + ' card back'); }
  if (rec) { const label = has(MUSIC, rec.music); add('music:' + rec.music, label && label + ' music'); }
  return out;
}

// labels of the premium things in rec that its already published version (old, or null) doesn't have
function newPremium(rec, old) {
  const had = premiumIn(old);
  return [...premiumIn(rec)].filter(([k]) => !had.has(k)).map(([, label]) => label);
}

module.exports = { premiumIn, newPremium, TEX, LIQUID, COLLECT, BALL, ENEMY, PICTURE, CARD_BACK, MUSIC };
