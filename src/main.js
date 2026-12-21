const { app, BrowserWindow, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');

// Keep the game, accounts and update cache across the display-name change.
const dataDirectory = path.join(app.getPath('appData'), 'chroniques-rp-launcher');
fs.mkdirSync(dataDirectory, { recursive: true });
app.setPath('userData', dataDirectory);

const config = require('./config');
const { compareVersions } = require('./core');
const {
  INSTANCE_ID,
  configurePrism,
  extractRuntime,
  getPrismPaths,
  hasMinecraftAccount,
  memoryState,
  saveMemory,
  applyMemory,
  readInstalledPackVersion,
  syncMrpack,
} = require('./game-engine');
const { downloadVerifiedFile, fetchManifest, verifiedFileExists } = require('./release');

let mainWindow;
let remoteManifest = null;
let manifestError = null;
let manifestPromise = null;
let transfer = null;
let setupPromise = null;
let serverReachable = null;

function checkServer() {
  const [host, port] = config.serverAddress.split(':');
  const socket = net.createConnection({ host, port: Number(port) });
  const finish = (reachable) => {
    socket.destroy();
    serverReachable = reachable;
    sendState();
  };
  socket.setTimeout(3500, () => finish(false));
  socket.once('connect', () => finish(true));
  socket.once('error', () => finish(false));
}

function getRootDirectory() {
  return path.join(app.getPath('userData'), 'game');
}

function getEmbeddedPackPath() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'pack', config.packFileName);
  return path.join(__dirname, '..', 'assets', config.packFileName);
}

function getCacheDirectory(kind) {
  return path.join(app.getPath('userData'), 'downloads', kind);
}

function getPackDescriptor() {
  if (remoteManifest) return { ...remoteManifest.pack, remote: true };
  return {
    version: config.packVersion,
    fileName: config.packFileName,
    url: null,
    sha256: null,
    size: null,
    remote: false,
  };
}

function getCachedPath(artifact, kind) {
  return path.join(getCacheDirectory(kind), artifact.fileName);
}

function getAvailablePackPath(descriptor = getPackDescriptor()) {
  if (descriptor.remote) {
    const cached = getCachedPath(descriptor, 'packs');
    if (fs.existsSync(cached)) return cached;
  }
  if (descriptor.version === config.packVersion) {
    const embedded = getEmbeddedPackPath();
    if (fs.existsSync(embedded)) return embedded;
  }
  return null;
}

function getLauncherUpdate() {
  // Microsoft Store owns application updates for packaged builds. The modpack
  // manifest remains active, but the launcher must not replace itself with an
  // unsigned EXE after Microsoft has installed the Store package.
  if (process.windowsStore) return null;
  if (!remoteManifest || compareVersions(remoteManifest.launcher.version, config.appVersion) <= 0) return null;
  return { available: true, version: remoteManifest.launcher.version };
}

function getState() {
  const paths = getPrismPaths(getRootDirectory());
  const pack = getPackDescriptor();
  const installedPackVersion = readInstalledPackVersion(paths.instanceDir);
  return {
    config: { ...config, packVersion: pack.version, prism: undefined },
    runtimeReady: fs.existsSync(paths.executable),
    accountReady: hasMinecraftAccount(paths.dataDir),
    installedPackVersion,
    gameReady: fs.existsSync(paths.executable) && installedPackVersion === pack.version,
    packAvailable: Boolean(getAvailablePackPath(pack)) || Boolean(remoteManifest),
    launcherUpdate: getLauncherUpdate(),
    releaseOnline: Boolean(remoteManifest),
    serverReachable,
    manifestError,
    transfer,
  };
}

function sendState() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('launcher:state', getState());
}

function sendProgress(kind, progress) {
  transfer = { kind, ...progress };
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('launcher:progress', transfer);
}

async function refreshManifest(force = false) {
  if (manifestPromise && !force) return manifestPromise;
  manifestPromise = (async () => {
    try {
      remoteManifest = await fetchManifest(config.remoteManifestUrl);
      manifestError = null;
    } catch (error) {
      manifestError = error.message;
      if (force) remoteManifest = null;
    } finally {
      manifestPromise = null;
      sendState();
    }
    return remoteManifest;
  })();
  return manifestPromise;
}

async function ensureRemoteArtifact(artifact, kind) {
  const destination = getCachedPath(artifact, kind);
  if (await verifiedFileExists(destination, artifact.sha256)) return destination;
  return downloadVerifiedFile(artifact, destination, (progress) => sendProgress(kind, progress));
}

async function ensurePack() {
  const descriptor = getPackDescriptor();
  const available = getAvailablePackPath(descriptor);
  if (available && !descriptor.remote) return available;
  if (available && await verifiedFileExists(available, descriptor.sha256)) return available;
  if (!descriptor.remote) throw new Error('Le pack intégré est introuvable.');
  return ensureRemoteArtifact(descriptor, 'pack');
}

async function ensureRuntime() {
  const root = getRootDirectory();
  const paths = getPrismPaths(root);
  if (fs.existsSync(paths.executable)) {
    configurePrism(paths.dataDir);
    return paths;
  }
  sendProgress('runtime', { percent: 1, detail: 'Téléchargement du moteur de jeu' });
  const zipPath = await ensureRemoteArtifact(config.prism, 'runtime');
  sendProgress('runtime', { percent: 96, detail: 'Installation du moteur de jeu' });
  await extractRuntime(zipPath, paths.runtimeDir);
  if (!fs.existsSync(paths.executable)) throw new Error("Le moteur de jeu n'a pas été correctement installé.");
  configurePrism(paths.dataDir);
  sendProgress('runtime', { percent: 100, detail: 'Moteur de jeu prêt' });
  return paths;
}

async function ensureGame() {
  if (setupPromise) return setupPromise;
  setupPromise = (async () => {
    const root = getRootDirectory();
    const memory = memoryState(root);
    if (!memory.confirmed) throw new Error('Choisissez la mémoire à allouer à Minecraft.');
    const paths = await ensureRuntime();
    const packPath = await ensurePack();
    const requiredVersion = getPackDescriptor().version;
    if (readInstalledPackVersion(paths.instanceDir) !== requiredVersion) {
      await syncMrpack(packPath, root, (progress) => sendProgress('pack', progress));
    }
    applyMemory(root, memory.gb);
    return paths;
  })();
  try {
    return await setupPromise;
  } finally {
    setupPromise = null;
    transfer = null;
    sendState();
  }
}

function launchPrism(paths, args = [], revealWindow = false) {
  if (revealWindow && mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  try {
    const child = spawn(paths.executable, ['-d', paths.dataDir, ...args], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return child;
  } catch (error) {
    if (revealWindow && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    throw error;
  }
}

function restoreMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function watchForAccount(paths) {
  const deadline = Date.now() + (15 * 60 * 1000);
  const timer = setInterval(() => {
    sendState();
    if (hasMinecraftAccount(paths.dataDir)) {
      clearInterval(timer);
      restoreMainWindow();
      return;
    }
    if (Date.now() >= deadline) clearInterval(timer);
  }, 2000);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1040,
    height: 690,
    minWidth: 880,
    minHeight: 610,
    show: false,
    backgroundColor: '#400812',
    icon: path.join(__dirname, 'ui', 'anno.ico'),
    title: 'Anno Craft',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    checkServer();
    void refreshManifest();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

ipcMain.handle('launcher:memory', () => memoryState(getRootDirectory()));
ipcMain.handle('launcher:save-memory', (_event, gb) => {
  if (setupPromise) throw new Error('Patientez jusqu’à la fin de la préparation.');
  return saveMemory(getRootDirectory(), gb);
});

ipcMain.handle('launcher:get-state', async () => {
  if (!remoteManifest && !manifestPromise) await refreshManifest();
  return getState();
});

ipcMain.handle('launcher:setup-game', async () => {
  try {
    const paths = await ensureGame();
    if (!hasMinecraftAccount(paths.dataDir)) {
      launchPrism(paths, [], true);
      watchForAccount(paths);
    }
    return { ok: true, needsAccount: !hasMinecraftAccount(paths.dataDir) };
  } catch (error) {
    transfer = null;
    sendState();
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('launcher:connect-account', async () => {
  try {
    const paths = await ensureRuntime();
    launchPrism(paths, [], true);
    watchForAccount(paths);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('launcher:update-app', async () => {
  if (process.windowsStore) return { ok: true };
  const update = getLauncherUpdate();
  if (!update || !remoteManifest) return { ok: true };
  try {
    const installerPath = await ensureRemoteArtifact(remoteManifest.launcher, 'launcher');
    const child = spawn(installerPath, [], { detached: true, stdio: 'ignore' });
    child.unref();
    setTimeout(() => app.quit(), 500);
    return { ok: true };
  } catch (error) {
    transfer = null;
    sendState();
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('launcher:play', async () => {
  try {
    const paths = await ensureGame();
    if (!hasMinecraftAccount(paths.dataDir)) {
      launchPrism(paths);
      return { ok: false, error: 'Connectez votre compte Microsoft dans la fenêtre ouverte, puis revenez cliquer sur Jouer.' };
    }
    launchPrism(paths, ['--launch', INSTANCE_ID, '--server', config.serverAddress]);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('launcher:refresh', async () => {
  checkServer();
  await refreshManifest(true);
  return getState();
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
