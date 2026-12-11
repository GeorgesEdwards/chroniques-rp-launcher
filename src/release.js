const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

function assertHttpsUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} n'est pas une URL valide.`);
  }
  if (parsed.protocol !== 'https:') throw new Error(`${label} doit utiliser HTTPS.`);
}

function validateArtifact(value, label) {
  if (!value || typeof value !== 'object') throw new Error(`${label} est absent du manifeste.`);
  if (!VERSION_PATTERN.test(String(value.version || ''))) throw new Error(`${label}.version est invalide.`);
  if (!String(value.fileName || '').trim()) throw new Error(`${label}.fileName est absent.`);
  assertHttpsUrl(value.url, `${label}.url`);
  if (!SHA256_PATTERN.test(String(value.sha256 || ''))) throw new Error(`${label}.sha256 est invalide.`);
  return {
    version: String(value.version),
    fileName: path.basename(String(value.fileName)),
    url: String(value.url),
    sha256: String(value.sha256).toLowerCase(),
    size: Number.isFinite(Number(value.size)) ? Number(value.size) : null,
  };
}

function validateManifest(value) {
  if (!value || typeof value !== 'object') throw new Error('Le manifeste de distribution est invalide.');
  if (Number(value.schemaVersion) !== 1) throw new Error('Version de manifeste non prise en charge.');
  return {
    schemaVersion: 1,
    generatedAt: String(value.generatedAt || ''),
    launcher: validateArtifact(value.launcher, 'launcher'),
    pack: validateArtifact(value.pack, 'pack'),
  };
}

async function fetchManifest(url, fetchImpl = globalThis.fetch) {
  assertHttpsUrl(url, 'remoteManifestUrl');
  if (typeof fetchImpl !== 'function') throw new Error('Le téléchargement HTTPS est indisponible.');
  const response = await fetchImpl(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Chroniques-RP-Launcher' },
  });
  if (!response.ok) throw new Error(`Le serveur de mises à jour répond ${response.status}.`);
  return validateManifest(await response.json());
}

async function hashFile(filePath) {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  stream.on('data', (chunk) => hash.update(chunk));
  await once(stream, 'end');
  return hash.digest('hex');
}

async function verifiedFileExists(filePath, expectedSha256) {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return false;
    return (await hashFile(filePath)).toLowerCase() === expectedSha256.toLowerCase();
  } catch {
    return false;
  }
}

async function downloadVerifiedFile(artifact, destination, onProgress = () => {}) {
  const response = await fetch(artifact.url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Chroniques-RP-Launcher' },
  });
  if (!response.ok || !response.body) {
    throw new Error(`Téléchargement impossible (${response.status}).`);
  }

  await fs.promises.mkdir(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.part`;
  await fs.promises.rm(temporary, { force: true });

  const output = fs.createWriteStream(temporary, { flags: 'w' });
  const hash = crypto.createHash('sha256');
  const total = Number(response.headers.get('content-length')) || artifact.size || 0;
  let received = 0;

  try {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      hash.update(chunk);
      received += chunk.length;
      if (!output.write(chunk)) await once(output, 'drain');
      onProgress({ received, total, percent: total ? Math.round((received / total) * 100) : null });
    }
    output.end();
    await once(output, 'finish');

    const actual = hash.digest('hex');
    if (actual !== artifact.sha256) throw new Error('Le contrôle SHA-256 du fichier téléchargé a échoué.');
    await fs.promises.rm(destination, { force: true });
    await fs.promises.rename(temporary, destination);
    return destination;
  } catch (error) {
    output.destroy();
    await fs.promises.rm(temporary, { force: true });
    throw error;
  }
}

module.exports = {
  downloadVerifiedFile,
  fetchManifest,
  hashFile,
  validateManifest,
  verifiedFileExists,
};
