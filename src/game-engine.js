const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const AdmZip = require('adm-zip');

const INSTANCE_ID = 'ChroniquesRP';
const MANAGED_FILE = '.chroniques-managed.json';

function safeRelativePath(value) {
  const normalized = String(value || '').replaceAll('\\', '/');
  if (!normalized || normalized.startsWith('/') || normalized.includes('\0') || normalized.includes(':')) {
    throw new Error(`Chemin de pack interdit : ${value}`);
  }
  const parts = normalized.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`Chemin de pack interdit : ${value}`);
  }
  return parts.join(path.sep);
}

// Pack defaults seed a new profile. Older launchers also listed these files
// in MANAGED_FILE, so apply the same ownership rule when pruning old paths.
function isPlayerSetting(relative) {
  const name = relative.replaceAll('\\', '/').toLowerCase();
  if (/^options[^/]*\.txt$/.test(name) || name === 'servers.dat') return true;
  if (name.startsWith('shaderpacks/')) return !name.endsWith('.zip');
  if (!name.startsWith('config/')) return false;
  // Gameplay rules, block compatibility and building assets belong to the pack.
  return name !== 'config/fallingtree.json'
    && name !== 'config/everycomp-hazardous.toml'
    && !name.startsWith('config/worldedit/schematics/');
}

function retainOnRemoval(relative) {
  // A selected shader or resource pack can still be referenced by an older
  // filename after the server adds a newer version.
  return isPlayerSetting(relative) || /^(shaderpacks|resourcepacks)[/\\]/i.test(relative);
}

async function seedSettings(destination, write) {
  try {
    await write();
  } catch (error) {
    if (error.code !== 'EEXIST' || !(await fsp.stat(destination)).isFile()) throw error;
  }
}

async function digestFile(filePath, algorithm) {
  const hash = crypto.createHash(algorithm);
  await pipeline(fs.createReadStream(filePath), hash);
  return hash.digest('hex');
}

async function matchesHash(filePath, hashes = {}) {
  try {
    const algorithm = hashes.sha512 ? 'sha512' : hashes.sha1 ? 'sha1' : null;
    if (!algorithm) return false;
    return (await digestFile(filePath, algorithm)) === String(hashes[algorithm]).toLowerCase();
  } catch {
    return false;
  }
}

function requestStream(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error('Trop de redirections pendant le téléchargement.'));
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return reject(new Error('Seuls les téléchargements HTTPS sont autorisés.'));
    const request = https.get(parsed, { headers: { 'User-Agent': 'Chroniques-RP-Launcher' } }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        return resolve(requestStream(new URL(response.headers.location, parsed).toString(), redirects + 1));
      }
      if (response.statusCode !== 200) {
        response.resume();
        return reject(new Error(`Téléchargement refusé (HTTP ${response.statusCode}).`));
      }
      resolve(response);
    });
    request.setTimeout(30000, () => request.destroy(new Error('Le téléchargement a expiré.')));
    request.on('error', reject);
  });
}

async function downloadPackFile(file, destination, seedOnly) {
  if (!Array.isArray(file.downloads) || !file.downloads.length) {
    throw new Error(`Aucune source disponible pour ${file.path}.`);
  }
  await fsp.mkdir(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.chroniques-download`;
  await fsp.rm(temporary, { force: true });
  try {
    const response = await requestStream(file.downloads[0]);
    await pipeline(response, fs.createWriteStream(temporary, { flags: 'wx' }));
    if (!(await matchesHash(temporary, file.hashes))) {
      throw new Error(`Le contrôle d'intégrité a échoué pour ${file.path}.`);
    }
    if (seedOnly) {
      await seedSettings(destination, () => fsp.copyFile(temporary, destination, fs.constants.COPYFILE_EXCL));
    } else {
      await fsp.rm(destination, { force: true });
      await fsp.rename(temporary, destination);
    }
  } catch (error) {
    await fsp.rm(temporary, { force: true });
    throw error;
  }
}

function readMrpack(packPath) {
  const archive = new AdmZip(packPath);
  const indexEntry = archive.getEntry('modrinth.index.json');
  if (!indexEntry) throw new Error('Le pack ne contient pas modrinth.index.json.');
  const index = JSON.parse(indexEntry.getData().toString('utf8'));
  if (index.formatVersion !== 1 || index.game !== 'minecraft' || !Array.isArray(index.files)) {
    throw new Error('Le format du modpack est invalide.');
  }
  return { archive, index };
}

function getPrismPaths(root) {
  return {
    runtimeDir: path.join(root, 'runtime', 'prism'),
    executable: path.join(root, 'runtime', 'prism', 'prismlauncher.exe'),
    dataDir: path.join(root, 'prism-data'),
    instanceDir: path.join(root, 'prism-data', 'instances', INSTANCE_ID),
    gameDir: path.join(root, 'prism-data', 'instances', INSTANCE_ID, 'minecraft'),
  };
}

function hasMinecraftAccount(dataDir) {
  try {
    const payload = JSON.parse(fs.readFileSync(path.join(dataDir, 'accounts.json'), 'utf8'));
    return Array.isArray(payload.accounts) && payload.accounts.some((account) => !account.disabled);
  } catch {
    return false;
  }
}

function readInstalledPackVersion(instanceDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(instanceDir, MANAGED_FILE), 'utf8')).version || null;
  } catch {
    return null;
  }
}

function addMissingDefaults(configPath, defaults) {
  let content = '';
  try {
    content = fs.readFileSync(configPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const existing = new Set(content.split(/\r?\n/).map(line => line.split('=', 1)[0].trim()));
  const missing = defaults.filter(([key]) => !existing.has(key));
  if (!missing.length) return;
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const separator = content && !content.endsWith('\n') ? newline : '';
  fs.appendFileSync(configPath, separator + missing.map(pair => pair.join('=')).join(newline) + newline);
}

function configurePrism(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  addMissingDefaults(path.join(dataDir, 'prismlauncher.cfg'), [
    ['Language', 'fr_FR'],
    ['CloseAfterLaunch', 'true'],
    ['QuitAfterGameStop', 'true'],
    ['ShowConsole', 'false'],
    ['AutoCloseConsole', 'true'],
    ['ShowConsoleOnError', 'true'],
    ['AutomaticJavaSwitch', 'true'],
    ['AutomaticJavaDownload', 'true'],
    ['AutomaticJavaUpdate', 'true'],
    ['UserAskedAboutAutomaticJavaDownload', 'true'],
  ]);
}

async function extractRuntime(zipPath, runtimeDir) {
  const temporary = `${runtimeDir}.new`;
  await fsp.rm(temporary, { recursive: true, force: true });
  await fsp.mkdir(temporary, { recursive: true });
  const archive = new AdmZip(zipPath);
  for (const entry of archive.getEntries()) {
    if (entry.isDirectory) continue;
    const relative = safeRelativePath(entry.entryName);
    const destination = path.join(temporary, relative);
    await fsp.mkdir(path.dirname(destination), { recursive: true });
    await fsp.writeFile(destination, entry.getData());
  }
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.rename(temporary, runtimeDir);
}

const MEMORY_FILE = 'memory.json';

function memoryLimits(totalMemoryBytes = os.totalmem()) {
  const total = Math.round(totalMemoryBytes / 1024 ** 3);
  const min = 8;
  const max = Math.max(min, total - 4);
  const recommended = total < 16 ? min : total < 24 ? 10 : total < 32 ? 12 : total < 48 ? 14 : 16;
  return { min, max, total, recommended };
}

function recommendedMemoryMb(totalMemoryBytes) {
  return memoryLimits(totalMemoryBytes).recommended * 1024;
}

function validMemory(gb, { min, max }) {
  return Number.isInteger(gb) && gb >= min && gb <= max;
}

function memoryState(root, totalMemoryBytes) {
  const limits = memoryLimits(totalMemoryBytes);
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(path.join(root, MEMORY_FILE), 'utf8'))?.gb;
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  const confirmed = validMemory(saved, limits);
  let gb = confirmed ? saved : limits.recommended;
  // An existing Prism allocation is a suggestion, not a confirmed choice.
  if (!confirmed) {
    const cfg = path.join(getPrismPaths(root).instanceDir, 'instance.cfg');
    if (fs.existsSync(cfg)) {
      const current = fs.readFileSync(cfg, 'utf8').match(/^MaxMemAlloc=(\d+)\r?$/m);
      const previous = Number(current?.[1]) / 1024;
      if (validMemory(previous, limits)) gb = previous;
    }
  }
  return { ...limits, confirmed, gb };
}

function atomicWrite(file, content) {
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, content, { flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function applyMemory(root, gb) {
  const file = path.join(getPrismPaths(root).instanceDir, 'instance.cfg');
  if (!fs.existsSync(file)) return;
  const original = fs.readFileSync(file, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const values = new Map([['OverrideMemory', 'true'], ['MaxMemAlloc', String(gb * 1024)]]);
  const seen = new Set();
  // MinMemAlloc is Java's startup heap. Keep it unless it exceeds the new cap.
  const updated = original.replace(/^(OverrideMemory|MaxMemAlloc|MinMemAlloc)=([^\r\n]*)/gm, (_, key, value) => {
    const next = key === 'MinMemAlloc' ? (Number(value) > gb * 1024 ? '1024' : value) : values.get(key);
    seen.add(key);
    return key + '=' + next;
  });
  const extra = [...values].filter(([key]) => !seen.has(key)).map(pair => pair.join('=')).join(newline);
  const output = extra ? updated + (updated.endsWith('\n') ? '' : newline) + extra + newline : updated;
  if (output !== original) atomicWrite(file, output);
}

function saveMemory(root, gb, totalMemoryBytes) {
  const limits = memoryLimits(totalMemoryBytes);
  if (!validMemory(gb, limits)) throw new Error(`Choisissez entre ${limits.min} et ${limits.max} Go.`);
  fs.mkdirSync(root, { recursive: true });
  applyMemory(root, gb);
  atomicWrite(path.join(root, MEMORY_FILE), JSON.stringify({ gb }) + '\n');
  return { ...limits, gb, confirmed: true };
}

function writeInstanceMetadata(instanceDir, index, memoryMb = recommendedMemoryMb()) {
  const minecraft = index.dependencies?.minecraft;
  const neoforge = index.dependencies?.neoforge;
  if (!minecraft || !neoforge) throw new Error('Les versions Minecraft/NeoForge sont absentes du pack.');
  const mmcPack = {
    components: [
      { important: true, uid: 'net.minecraft', version: minecraft },
      { important: true, uid: 'net.neoforged', version: neoforge },
    ],
    formatVersion: 1,
  };
  fs.mkdirSync(instanceDir, { recursive: true });
  fs.writeFileSync(path.join(instanceDir, 'mmc-pack.json'), `${JSON.stringify(mmcPack, null, 2)}\n`);
  addMissingDefaults(path.join(instanceDir, 'instance.cfg'), [
    ['InstanceType', 'OneSix'],
    ['name', 'Anno Craft'],
    ['MaxMemAlloc', memoryMb],
    ['MinMemAlloc', '1024'],
    ['OverrideMemory', 'true'],
    ['OverrideJavaLocation', 'false'],
    ['iconKey', 'default'],
  ]);
}

async function installOverrides(archive, gameDir, managedPaths) {
  for (const entry of archive.getEntries()) {
    if (entry.isDirectory) continue;
    // ZIPs produced on Windows can contain backslashes even though the
    // Modrinth format specifies forward slashes. Normalise both forms before
    // detecting overrides so private/client files are not silently skipped.
    const entryName = entry.entryName.replaceAll('\\', '/');
    const prefix = entryName.startsWith('client-overrides/')
      ? 'client-overrides/'
      : entryName.startsWith('overrides/')
        ? 'overrides/'
        : null;
    if (!prefix) continue;
    const rawRelative = entryName.slice(prefix.length);
    if (!rawRelative) continue;
    const relative = safeRelativePath(rawRelative);
    const destination = path.join(gameDir, relative);
    await fsp.mkdir(path.dirname(destination), { recursive: true });
    if (isPlayerSetting(relative)) {
      await seedSettings(destination, () => fsp.writeFile(destination, entry.getData(), { flag: 'wx' }));
    } else {
      await fsp.writeFile(destination, entry.getData());
      managedPaths.add(relative);
    }
  }
}

async function mapLimit(values, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const current = cursor;
      cursor += 1;
      await worker(values[current], current);
    }
  });
  await Promise.all(runners);
}

async function syncMrpack(packPath, root, onProgress = () => {}) {
  const paths = getPrismPaths(root);
  const { archive, index } = readMrpack(packPath);
  await fsp.mkdir(paths.gameDir, { recursive: true });
  const memory = memoryState(root);
  writeInstanceMetadata(paths.instanceDir, index, memory.gb * 1024);
  if (memory.confirmed) applyMemory(root, memory.gb);
  const previousFile = path.join(paths.instanceDir, MANAGED_FILE);
  let previous = { paths: [] };
  try { previous = JSON.parse(await fsp.readFile(previousFile, 'utf8')); } catch {}
  const clientFiles = index.files.filter((file) => file.env?.client !== 'unsupported');
  const managedPaths = new Set();
  let completed = 0;
  onProgress({ phase: 'pack', percent: 1, detail: 'Analyse du modpack' });
  await mapLimit(clientFiles, 4, async (file) => {
    const relative = safeRelativePath(file.path);
    const destination = path.join(paths.gameDir, relative);
    const seedOnly = isPlayerSetting(relative);
    if (!seedOnly) managedPaths.add(relative);
    const present = seedOnly ? fs.existsSync(destination) : await matchesHash(destination, file.hashes);
    if (!present) await downloadPackFile(file, destination, seedOnly);
    completed += 1;
    onProgress({
      phase: 'pack',
      percent: Math.max(2, Math.round((completed / Math.max(1, clientFiles.length)) * 92)),
      detail: `${completed}/${clientFiles.length} fichiers`,
    });
  });
  await installOverrides(archive, paths.gameDir, managedPaths);
  for (const oldRelative of previous.paths || []) {
    const relative = safeRelativePath(oldRelative);
    if (managedPaths.has(relative) || retainOnRemoval(relative)) continue;
    await fsp.rm(path.join(paths.gameDir, relative), { force: true });
  }
  const metadata = {
    version: index.versionId,
    installedAt: new Date().toISOString(),
    paths: [...managedPaths].sort(),
  };
  await fsp.writeFile(previousFile, `${JSON.stringify(metadata, null, 2)}\n`);
  onProgress({ phase: 'pack', percent: 100, detail: 'Modpack prêt' });
  return { version: index.versionId, paths };
}

module.exports = {
  INSTANCE_ID,
  digestFile,
  configurePrism,
  extractRuntime,
  getPrismPaths,
  hasMinecraftAccount,
  installOverrides,
  matchesHash,
  memoryState,
  saveMemory,
  applyMemory,
  readInstalledPackVersion,
  readMrpack,
  recommendedMemoryMb,
  safeRelativePath,
  syncMrpack,
};
