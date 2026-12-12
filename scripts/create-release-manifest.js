const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const config = require(path.join(root, 'src', 'config.js'));
const baseUrl = String(process.env.CHRONIQUES_RELEASE_BASE_URL || '').replace(/\/$/, '');
const launcherBaseUrl = String(process.env.CHRONIQUES_LAUNCHER_BASE_URL || baseUrl).replace(/\/$/, '');
const packBaseUrl = String(process.env.CHRONIQUES_PACK_BASE_URL || baseUrl).replace(/\/$/, '');

if (!launcherBaseUrl.startsWith('https://') || !packBaseUrl.startsWith('https://')) {
  console.error('Définissez CHRONIQUES_RELEASE_BASE_URL avec l’URL HTTPS de la publication.');
  process.exit(1);
}

function artifact(filePath, version, artifactBaseUrl) {
  if (!fs.existsSync(filePath)) throw new Error(`Fichier absent : ${filePath}`);
  const fileName = path.basename(filePath);
  const content = fs.readFileSync(filePath);
  return {
    version,
    fileName,
    url: `${artifactBaseUrl}/${encodeURIComponent(fileName)}`,
    sha256: crypto.createHash('sha256').update(content).digest('hex'),
    size: content.length,
  };
}

const manifest = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  launcher: artifact(
    path.join(root, 'dist', `Chroniques-RP-Launcher-Setup-${pkg.version}.exe`),
    pkg.version,
    launcherBaseUrl,
  ),
  pack: artifact(path.join(root, 'assets', config.packFileName), config.packVersion, packBaseUrl),
};

fs.writeFileSync(path.join(root, 'dist', 'channel.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Manifeste créé : dist/channel.json (${pkg.version} / pack ${config.packVersion})`);
