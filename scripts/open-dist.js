// Opens dist/index.html in the default browser (used after `npm run build`).
// With a URL argument it opens that instead: node scripts/open-dist.js http://localhost:3000
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const arg = process.argv[2];
const file = arg || path.resolve(__dirname, '..', 'dist', 'index.html');
if (!arg && !fs.existsSync(file)) { console.error('Not found: ' + file); process.exit(1); }

const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', file]]
  : process.platform === 'darwin' ? ['open', [file]]
  : ['xdg-open', [file]];
spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref();
console.log('Opened ' + file);
