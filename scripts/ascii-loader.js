// Webpack loader: rewrites every non-ASCII character as a \uXXXX escape so the built
// HTML stays pure ASCII even in unminified dev builds. Used for phaser.min.js, whose
// only non-ASCII characters sit inside string literals (where the escape is equivalent).
module.exports = function asciiLoader(source) {
  return source.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
};
