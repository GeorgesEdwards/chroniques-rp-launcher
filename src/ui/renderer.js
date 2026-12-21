const primary = document.getElementById('primary-action');
const primaryLabel = document.getElementById('primary-label');
const statusIcon = document.getElementById('status-icon');
const statusTitle = document.getElementById('status-title');
const statusDetail = document.getElementById('status-detail');
const helper = document.getElementById('helper');
const errorBox = document.getElementById('error');
const refreshButton = document.getElementById('refresh');
const progressWrap = document.getElementById('progress-wrap');
const progressBar = document.getElementById('progress-bar');

let currentAction = null;
let busy = false;
let memory;
const memoryButton = document.getElementById('memory-open');
const dialog = document.getElementById('memory-dialog');
const range = document.getElementById('memory-range');
const minus = document.getElementById('memory-minus');
const plus = document.getElementById('memory-plus');
const recommended = document.getElementById('memory-recommend');
const save = document.getElementById('memory-save');
const cancel = document.getElementById('memory-cancel');
const memoryError = document.getElementById('memory-error');

function updateControls() {
  primary.disabled = busy || !currentAction || (!memory?.confirmed && currentAction !== 'update-app');
  memoryButton.disabled = busy;
  memoryButton.textContent = memory?.confirmed ? `RAM · ${memory.gb} Go` : 'Régler la RAM';
}

function showValue(gb) {
  range.value = gb;
  const value = Number(range.value);
  document.getElementById('memory-value').value = `${value} Go`;
  range.setAttribute('aria-valuetext', `${value} Go`);
  minus.disabled = value <= memory.min;
  plus.disabled = value >= memory.max;
  const remaining = memory.total - value;
  document.getElementById('memory-machine').textContent = remaining < 4
    ? `${memory.total} Go détectés. Avec 8 Go pour Minecraft, Windows risque de manquer de mémoire. Ferme les autres applications.`
    : `${memory.total} Go détectés · ${remaining} Go hors du jeu`;
}

function openMemory() {
  range.min = memory.min;
  range.max = memory.max;
  range.disabled = memory.min === memory.max;
  document.getElementById('memory-min').textContent = `${memory.min} Go min.`;
  document.getElementById('memory-max').textContent = `${memory.max} Go max.`;
  recommended.textContent = `Utiliser la valeur conseillée (${memory.recommended} Go)`;
  recommended.hidden = range.disabled;
  memoryError.textContent = '';
  cancel.hidden = !memory.confirmed;
  showValue(memory.gb);
  dialog.showModal();
}

async function loadMemory(edit = false) {
  try {
    memory = await window.chroniquesLauncher.memory();
    if (edit || !memory.confirmed) openMemory();
  } catch (error) {
    errorBox.textContent = error.message;
  }
  updateControls();
}

memoryButton.addEventListener('click', () => loadMemory(true));
range.addEventListener('input', () => showValue(range.value));
minus.addEventListener('click', () => showValue(Number(range.value) - 1));
plus.addEventListener('click', () => showValue(Number(range.value) + 1));
recommended.addEventListener('click', () => showValue(memory.recommended));
cancel.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => {
  if (!memory.confirmed || save.disabled) event.preventDefault();
});
document.getElementById('memory-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled) return;
  save.disabled = cancel.disabled = true;
  try {
    memory = await window.chroniquesLauncher.saveMemory(Number(range.value));
    dialog.close();
    updateControls();
    primary.focus();
  } catch (error) {
    memoryError.textContent = error.message;
  } finally {
    save.disabled = cancel.disabled = false;
  }
});

function setBusy(value, label = 'PATIENTEZ') {
  busy = value;
  updateControls();
  if (value) primaryLabel.textContent = label;
  if (!value) {
    progressWrap.hidden = true;
    progressBar.style.width = '0%';
  }
}

function render(state) {
  const {
    config,
    runtimeReady,
    accountReady,
    installedPackVersion,
    gameReady,
    packAvailable,
    launcherUpdate,
    releaseOnline,
    manifestError,
  } = state;
  document.getElementById('game-version').textContent = config.minecraftVersion;
  document.getElementById('loader-version').textContent = config.loaderName;
  document.getElementById('pack-version').textContent = config.packVersion;
  document.getElementById('server-address').textContent = config.serverAddress;
  document.getElementById('launcher-version').textContent = `Launcher ${config.appVersion}`;
  const server = document.getElementById('server-status');
  server.textContent = state.serverReachable == null ? 'Vérification…'
    : state.serverReachable ? 'Serveur joignable' : 'Serveur injoignable';
  server.classList.toggle('live', Boolean(state.serverReachable));
  if (busy) return;

  if (launcherUpdate?.available) {
    currentAction = 'update-app';
    statusIcon.textContent = '↑';
    statusTitle.textContent = 'Mise à jour du launcher';
    statusDetail.textContent = `Version ${launcherUpdate.version} disponible`;
    primaryLabel.textContent = 'METTRE À JOUR';
    helper.textContent = "Le launcher télécharge et installe lui-même sa nouvelle version.";
  } else if (!packAvailable) {
    currentAction = 'refresh';
    statusIcon.textContent = '!';
    statusTitle.textContent = 'Distribution indisponible';
    statusDetail.textContent = 'Le pack local manque et Internet ne répond pas.';
    primaryLabel.textContent = 'RÉESSAYER';
    helper.textContent = manifestError || 'Vérifiez votre connexion Internet.';
  } else if (!runtimeReady || !gameReady) {
    currentAction = 'setup-game';
    statusIcon.textContent = '↓';
    statusTitle.textContent = installedPackVersion ? 'Mise à jour du royaume' : 'Première installation';
    statusDetail.textContent = `Pack requis : ${config.packVersion} · installation entièrement automatique`;
    primaryLabel.textContent = installedPackVersion ? 'METTRE À JOUR' : 'INSTALLER ET CONTINUER';
    helper.textContent = 'Minecraft, Java, NeoForge, les mods, textures et shaders seront préparés automatiquement.';
  } else if (!accountReady) {
    currentAction = 'connect-account';
    statusIcon.textContent = '1';
    statusTitle.textContent = 'Connexion Microsoft unique';
    statusDetail.textContent = 'Cette étape ne sera demandée qu’à la première utilisation.';
    primaryLabel.textContent = 'CONNECTER MON COMPTE';
    helper.textContent = 'Utilisez le compte Microsoft qui possède Minecraft Java, puis fermez la fenêtre de connexion.';
  } else {
    currentAction = 'play';
    statusIcon.textContent = '✓';
    statusTitle.textContent = 'Votre royaume est prêt';
    statusDetail.textContent = `Pack ${config.packVersion} synchronisé · connexion directe au serveur`;
    primaryLabel.textContent = 'JOUER MAINTENANT';
    helper.textContent = releaseOnline
      ? 'Un clic suffit pour vérifier, mettre à jour et lancer Anno Craft.'
      : `Mode hors ligne disponible${manifestError ? ` · ${manifestError}` : ''}`;
  }
  updateControls();
}

function renderProgress(progress) {
  progressWrap.hidden = false;
  const percent = Number.isFinite(progress.percent) ? progress.percent : 5;
  progressBar.style.width = `${Math.max(3, Math.min(100, percent))}%`;
  const labels = {
    launcher: 'MISE À JOUR DU LAUNCHER',
    runtime: 'INSTALLATION DU MOTEUR DE JEU',
    pack: 'SYNCHRONISATION DU MODPACK',
  };
  const label = labels[progress.kind] || 'PRÉPARATION';
  primaryLabel.textContent = `${label} · ${Math.round(percent)}%`;
  if (progress.detail) helper.textContent = progress.detail;
}

async function refresh() {
  try {
    render(await window.chroniquesLauncher.refresh());
  } catch (error) {
    errorBox.textContent = error.message;
  }
}

primary.addEventListener('click', async () => {
  if (!currentAction || busy) return;
  errorBox.textContent = '';
  setBusy(true, currentAction === 'play' ? 'OUVERTURE DU ROYAUME…' : 'PRÉPARATION…');
  try {
    let result;
    if (currentAction === 'setup-game') result = await window.chroniquesLauncher.setupGame();
    if (currentAction === 'connect-account') result = await window.chroniquesLauncher.connectAccount();
    if (currentAction === 'update-app') result = await window.chroniquesLauncher.updateApp();
    if (currentAction === 'play') result = await window.chroniquesLauncher.play();
    if (currentAction === 'refresh') result = { ok: true };
    if (result && !result.ok) throw new Error(result.error);
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    setBusy(false);
    await refresh();
  }
});

refreshButton.addEventListener('click', () => {
  errorBox.textContent = '';
  void refresh();
});
window.chroniquesLauncher.onState(render);
window.chroniquesLauncher.onProgress(renderProgress);
void loadMemory();
window.chroniquesLauncher.getState().then(render).catch((error) => {
  errorBox.textContent = error.message;
});
