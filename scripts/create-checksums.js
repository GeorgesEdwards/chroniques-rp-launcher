const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const config = require(path.join(root, 'src', 'config.js'));

const files = [
  path.join(root, 'dist', `Chroniques-RP-Launcher-Setup-${pkg.version}.exe`),
  path.join(root, 'assets', config.packFileName),
  path.join(root, 'dist', 'channel.json'),
];

function sha256(filePath) {
  if (!fs.existsSync(filePath)) throw new Error(`Fichier absent : ${filePath}`);
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

const lines = files.map((filePath) => `${sha256(filePath)}  ${path.basename(filePath)}`);
const destination = path.join(root, 'dist', 'SHA256SUMS.txt');
fs.writeFileSync(destination, `${lines.join('\n')}\n`, 'utf8');
console.log(`Empreintes creees : ${destination}`);
