// Opens dist/index.html in the default browser (used after `npm run build`).
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const file = path.resolve(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(file)) { console.error('Not found: ' + file); process.exit(1); }

const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', file]]
  : process.platform === 'darwin' ? ['open', [file]]
  : ['xdg-open', [file]];
spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref();
console.log('Opened ' + file);
