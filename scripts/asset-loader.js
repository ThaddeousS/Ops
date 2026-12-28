// Webpack loader for the server build: takes the art and sounds out of a generated *-data.js module. Each picture
// (a data: URI) and music track becomes a file of its own, named after its contents, and the module keeps its address;
// the short sounds go into one JSON file, so a game doesn't ask for 50 of them. Pictures under SMALL characters stay
// inline: a request each would cost more than they do. The code using them doesn't change (src/js/games/art.js, sfx.js).
const crypto = require('crypto');
const path = require('path');
const SMALL = 8000;

module.exports = function assetLoader(source) {
  const base = path.basename(this.resourcePath, '.js').replace(/-data$/, '');
  const emit = (name, body, ext) => {
    const file = `assets/${name}-${crypto.createHash('sha256').update(body).digest('hex').slice(0, 12)}.${ext}`;
    this.emitFile(file, body);
    return file;
  };
  if (base === 'sfx') {
    let packs = 0, tracks = 0;
    const out = source
      .replace(/export const SFX = (\{[\s\S]*?\n\});/, (_, json) => { packs++; return `export const SFX = "${emit('sounds', Buffer.from(JSON.stringify(JSON.parse(json))), 'json')}";`; })
      .replace(/"(\w+)": "([A-Za-z0-9+/=]{1000,})"/g, (_, id, b64) => { tracks++; return `"${id}": "${emit(id, Buffer.from(b64, 'base64'), 'mp3')}"`; });
    if (packs !== 1 || !tracks) throw new Error('asset-loader: sfx-data.js no longer looks as expected');
    return out;
  }
  return source.replace(/data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)/g, (uri, type, b64) =>
    (uri.length < SMALL ? uri : emit(base, Buffer.from(b64, 'base64'), type === 'jpeg' ? 'jpg' : type)));
};
