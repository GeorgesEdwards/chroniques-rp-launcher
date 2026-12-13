const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  configurePrism,
  getPrismPaths,
  hasMinecraftAccount,
  readMrpack,
  recommendedMemoryMb,
  safeRelativePath,
} = require('../src/game-engine');

test('adapte la mémoire du jeu à la RAM disponible', () => {
  const gib = 1024 * 1024 * 1024;
  assert.equal(recommendedMemoryMb(12 * gib), 6144);
  assert.equal(recommendedMemoryMb(16 * gib), 10240);
  assert.equal(recommendedMemoryMb(32 * gib), 14336);
  assert.equal(recommendedMemoryMb(64 * gib), 16384);
});

test('refuse les chemins qui peuvent sortir du dossier de jeu', () => {
  assert.throws(() => safeRelativePath('../secret.txt'), /interdit/);
  assert.throws(() => safeRelativePath('/secret.txt'), /interdit/);
  assert.equal(safeRelativePath('mods/example.jar'), path.join('mods', 'example.jar'));
});

test('détecte un compte Minecraft sans lire de jeton', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chroniques-account-'));
  fs.writeFileSync(path.join(root, 'accounts.json'), JSON.stringify({
    accounts: [{ id: 'profile-id', disabled: false }],
  }));
  assert.equal(hasMinecraftAccount(root), true);
});

test('lit le pack Chroniques RP et ses dépendances', () => {
  const pack = path.join(__dirname, '..', 'assets', 'Chroniques-RP-0.9.2.mrpack');
  const { index } = readMrpack(pack);
  assert.equal(index.versionId, '0.9.2');
  assert.equal(index.dependencies.minecraft, '1.21.1');
  assert.equal(index.dependencies.neoforge, '21.1.268');
  assert.ok(index.files.length > 50);
});

test('isole toutes les données du jeu dans le dossier du launcher', () => {
  const paths = getPrismPaths('C:\\Chroniques');
  assert.match(paths.executable, /prismlauncher\.exe$/);
  assert.match(paths.instanceDir, /ChroniquesRP$/);
});

test('configure le moteur pour rester discret et gérer Java automatiquement', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chroniques-prism-'));
  configurePrism(root);
  const config = fs.readFileSync(path.join(root, 'prismlauncher.cfg'), 'utf8');
  assert.match(config, /CloseAfterLaunch=true/);
  assert.match(config, /AutomaticJavaDownload=true/);
  assert.match(config, /Language=fr_FR/);
});
