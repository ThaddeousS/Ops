// Builds src/ twice (`--config-name single` or `server` for just one):
//   single  dist/index.html, ONE self-contained file (CSS, JS, Phaser, art and sounds inlined): what gets published or
//           opened from disk.
//   server  dist-server/, what server/ serves: a small page, with the script, Phaser, art and music as files in assets/,
//           named after their contents (so browsers keep them for good) and fetched when they're needed.
// Phaser is bundled from node_modules (prebuilt phaser.min.js, imported in src/js/games/art.js).
const fs = require('fs');
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const { DefinePlugin } = require('webpack');

const NAME = 'InlineAssetsPlugin';

// Replaces <script src> / <link href> tags emitted by HtmlWebpackPlugin with inline
// <script> / <style> blocks, drops the separate files, and fails the build if the
// final HTML is not pure ASCII (raw Unicode broke the page when sent by email).
// cssOnly: scripts stay files (the server build).
class InlineAssetsPlugin {
  constructor({ cssOnly = false } = {}) { this.cssOnly = cssOnly; }
  apply(compiler) {
    compiler.hooks.compilation.tap(NAME, (compilation) => {
      const inlined = [];
      HtmlWebpackPlugin.getHooks(compilation).alterAssetTagGroups.tap(NAME, (data) => {
        const inline = (tag) => {
          if (this.cssOnly && tag.tagName === 'script') return tag;
          const file = tag.attributes && (tag.attributes.src || tag.attributes.href);
          const asset = file && compilation.getAsset(decodeURIComponent(file));
          if (!asset) return tag;
          inlined.push(asset.name);
          const code = asset.source.source().toString();
          if (tag.tagName === 'script') return { tagName: 'script', voidTag: false, attributes: {}, innerHTML: code.replace(/<\/script/gi, '<\\/script'), meta: tag.meta };
          return { tagName: 'style', voidTag: false, attributes: {}, innerHTML: code.replace(/<\/style/gi, '<\\/style'), meta: tag.meta };
        };
        data.headTags = data.headTags.map(inline);
        data.bodyTags = data.bodyTags.map(inline);
      });
      HtmlWebpackPlugin.getHooks(compilation).beforeEmit.tap(NAME, (data) => {
        for (const name of inlined.splice(0)) if (compilation.getAsset(name)) compilation.deleteAsset(name);
        const text = data.html;
        const bad = text.search(/[^\x00-\x7f]/);
        if (bad >= 0) compilation.errors.push(new Error(`index.html has a non-ASCII character near: ${JSON.stringify(text.slice(Math.max(0, bad - 40), bad + 10))}. Write it as a \\uXXXX escape.`));
        return data;
      });
    });
  }
}

// Files of earlier server builds stay for KEEP_DAYS, because a page opened before a rebuild still asks for them.
// dist-server/.replaced.json says since when each one has been out of use.
const KEEP_DAYS = 7;
class PruneOldPlugin {
  apply(compiler) {
    compiler.hooks.afterEmit.tap('PruneOldPlugin', (compilation) => {
      if (compilation.errors.length) return;
      const out = compiler.outputPath, dir = path.join(out, 'assets'), list = path.join(out, '.replaced.json');
      let since = {}; try { since = JSON.parse(fs.readFileSync(list, 'utf8')); } catch (e) { /* the first build */ }
      const next = {};
      for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
        if (compilation.getAsset('assets/' + f)) continue;
        const t = since[f] || Date.now();
        if (Date.now() - t > KEEP_DAYS * 864e5) fs.rmSync(path.join(dir, f), { force: true }); else next[f] = t;
      }
      fs.writeFileSync(list, JSON.stringify(next));
    });
  }
}

module.exports = (env, argv) => {
  const prod = argv.mode === 'production';
  const build = (single) => ({
    name: single ? 'single' : 'server',
    entry: './src/js/main.js',
    output: single ? { path: path.resolve(__dirname, 'dist'), filename: 'main.js', publicPath: '', clean: true }
      : { path: path.resolve(__dirname, 'dist-server'), filename: 'assets/main.[contenthash:12].js', chunkFilename: 'assets/[name].[contenthash:12].js', publicPath: '' },
    devtool: false,
    // Phaser 4's package exports hide dist/; point straight at the prebuilt UMD bundle
    resolve: { alias: { 'phaser-prebuilt$': path.resolve(__dirname, 'node_modules/phaser/dist/phaser.min.js') } },
    module: {
      noParse: /phaser\.min\.js$/,                                      // prebuilt UMD bundle: nothing for webpack to resolve inside it
      parser: single ? { javascript: { dynamicImportMode: 'eager' } } : {},   // one file: import() must not split anything off
      rules: [
        { test: /\.css$/, use: [MiniCssExtractPlugin.loader, { loader: 'css-loader', options: { url: false } }] },
        { test: /phaser\.min\.js$/, use: path.resolve(__dirname, 'scripts/ascii-loader.js') },
        ...(single ? [] : [{ test: /-data\.js$/, include: path.resolve(__dirname, 'src/js'), use: path.resolve(__dirname, 'scripts/asset-loader.js') }]),
      ],
    },
    plugins: [
      new MiniCssExtractPlugin({ filename: 'main.css' }),
      new HtmlWebpackPlugin({ template: './src/index.html', inject: 'body', scriptLoading: 'blocking', minify: false }),
      new InlineAssetsPlugin({ cssOnly: !single }),
      ...(single ? [] : [new PruneOldPlugin()]),
      // API address baked into the build (src/js/store/store.js); empty = pick automatically
      new DefinePlugin({ __MGS_API__: JSON.stringify(process.env.MGS_API || '') }),
    ],
    optimization: {
      minimize: prod,
      minimizer: [new TerserPlugin({ extractComments: false, terserOptions: { format: { ascii_only: true, comments: false } } })],
    },
    performance: { hints: false },
  });
  return [build(true), build(false)];
};
