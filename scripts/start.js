// npm start: starts the server (http://localhost:3000). With --build_server it first builds the page the server serves
// (dist-server/). Both `npm start -- --build_server` and `npm start --build_server` work: npm keeps a flag given
// without the `--` for itself and passes it on as npm_config_build_server.
const { spawn, spawnSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
if (process.argv.includes('--build_server') || process.env.npm_config_build_server === 'true') {
  const built = spawnSync(process.execPath, [require.resolve('webpack/bin/webpack.js'), '--mode', 'production', '--config-name', 'server'], { cwd: root, stdio: 'inherit' });
  if (built.status !== 0) { console.error('The build failed, so the server was not started.'); process.exit(built.status || 1); }
}
// Node runs the server directly, not through a second npm: on Windows that's a batch file, and on Ctrl+C it asks
// "Terminate batch job (Y/N)?" after the terminal has its prompt back, so the two fight over what's typed.
// The same command as "start" (or, with --watch, "dev") in server/package.json.
const watch = process.argv.includes('--watch') ? ['--watch'] : [];
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--env-file-if-exists=.env', ...watch, 'src/index.js'], { cwd: path.join(root, 'server'), stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (s === 'SIGTERM') server.kill(s); });   // Ctrl+C reaches the server too: wait for it to finish
server.on('exit', (code) => process.exit(code || 0));
