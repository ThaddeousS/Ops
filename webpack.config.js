// Builds src/ into ONE self-contained file: dist/index.html (CSS and JS inlined).
// Phaser is bundled from node_modules (prebuilt phaser.min.js, imported in src/js/games/phaser.js).
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const { DefinePlugin } = require('webpack');

const NAME = 'InlineAssetsPlugin';

// Replaces <script src> / <link href> tags emitted by HtmlWebpackPlugin with inline
// <script> / <style> blocks, drops the separate files, and fails the build if the
// final HTML is not pure ASCII (raw Unicode broke the page when sent by email).
class InlineAssetsPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap(NAME, (compilation) => {
      const inlined = [];
      HtmlWebpackPlugin.getHooks(compilation).alterAssetTagGroups.tap(NAME, (data) => {
        const inline = (tag) => {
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
        if (bad >= 0) compilation.errors.push(new Error(`dist/index.html has a non-ASCII character near: ${JSON.stringify(text.slice(Math.max(0, bad - 40), bad + 10))}. Write it as a \\uXXXX escape.`));
        return data;
      });
    });
  }
}

module.exports = (env, argv) => {
  const prod = argv.mode === 'production';
  return {
    entry: './src/js/main.js',
    output: { path: path.resolve(__dirname, 'dist'), filename: 'main.js', publicPath: '', clean: true },
    devtool: false,
    // Phaser 4's package exports hide dist/; point straight at the prebuilt UMD bundle
    resolve: { alias: { 'phaser-prebuilt$': path.resolve(__dirname, 'node_modules/phaser/dist/phaser.min.js') } },
    module: {
      noParse: /phaser\.min\.js$/,                                      // prebuilt UMD bundle: nothing for webpack to resolve inside it
      rules: [
        { test: /\.css$/, use: [MiniCssExtractPlugin.loader, { loader: 'css-loader', options: { url: false } }] },
        { test: /phaser\.min\.js$/, use: path.resolve(__dirname, 'scripts/ascii-loader.js') },
      ],
    },
    plugins: [
      new MiniCssExtractPlugin({ filename: 'main.css' }),
      new HtmlWebpackPlugin({ template: './src/index.html', inject: 'body', scriptLoading: 'blocking', minify: false }),
      new InlineAssetsPlugin(),
      // API address baked into the build (src/js/store/store.js); empty = pick automatically
      new DefinePlugin({ __MGS_API__: JSON.stringify(process.env.MGS_API || '') }),
    ],
    optimization: {
      minimize: prod,
      minimizer: [new TerserPlugin({ extractComments: false, terserOptions: { format: { ascii_only: true, comments: false } } })],
    },
    performance: { hints: false },
  };
};
