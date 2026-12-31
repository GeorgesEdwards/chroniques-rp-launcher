const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const config = require('../src/config');

const {
  configurePrism,
  getPrismPaths,
  hasMinecraftAccount,
  installOverrides,
  readMrpack,
  recommendedMemoryMb,
  safeRelativePath,
} = require('../src/game-engine');

test('installe les overrides dont les chemins ZIP utilisent des antislashs Windows', async () => {
  const gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chroniques-overrides-'));
  const archive = new AdmZip();
  archive.addFile('overrides\\mods\\module-prive.jar', Buffer.from('module prive'));
  const managedPaths = new Set();

  await installOverrides(archive, gameDir, managedPaths);

  const relative = path.join('mods', 'module-prive.jar');
  assert.equal(fs.readFileSync(path.join(gameDir, relative), 'utf8'), 'module prive');
  assert.equal(managedPaths.has(relative), true);
});

test('adapte la mémoire du jeu à la RAM disponible', () => {
  const gib = 1024 * 1024 * 1024;
  assert.equal(recommendedMemoryMb(12 * gib), 8192);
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

test('le pack courant reste compatible avec les launchers qui exigent des chemins ZIP POSIX', () => {
  const pack = path.join(__dirname, '..', 'assets', config.packFileName);
  const { archive, index } = readMrpack(pack);
  const names = archive.getEntries().map((entry) => entry.entryName);

  assert.equal(index.versionId, config.packVersion);
  assert.equal(names.some((name) => name.includes('\\')), false);
  for (const required of [
    'client-overrides/mods/Anno-Conseil-1.0.0.jar',
    'client-overrides/mods/Anno-Imperial-1.0.0.jar',
    'overrides/mods/caleche-royale-1.7.0-Anno-Chevaux182.jar',
    'overrides/mods/RoyalAppearance-1.12.1-Hiver-V18-Anno.jar',
    'overrides/mods/IntimeRoyal-0.7.0.jar',
    'overrides/config/worldedit/schematics/Domaine_du_Sacre_complet.schem',
    'overrides/config/worldedit/schematics/Domaine_du_Sacre_145.schem',
    'overrides/config/worldedit/schematics/Domaine_du_Sacre_151.schem',
    'overrides/mods/MaisonsDuRoyaume-1.3.0.jar',
    'overrides/config/worldedit/schematics/Domaine_royal_des_Galeries.schem',
    'overrides/config/worldedit/schematics/Galeries_depuis_1.36.schem',
    'overrides/mods/Chateau_royal_props_1.51.0-external.jar',
    'overrides/config/worldedit/schematics/Domaine_royal_des_Orles.schem',
    'overrides/config/worldedit/schematics/Orles_depuis_1.35.schem',
    'overrides/mods/Campagne-0.3.0-Empire-beta.jar',
    'overrides/config/worldedit/schematics/Domaine_royal_du_Peristyle.schem',
    'overrides/mods/couronne-saint-edouard-1.4.0-annoF1.jar',
    'overrides/mods/GrandConseil-0.12.0-annoF1-Empire.jar',
    'overrides/mods/Menuiseries_du_palais-1.1.0.jar',
    'overrides/mods/chroniques_crown-1.2.4.jar',
    'overrides/mods/chroniques_royal_furniture-0.2.0.jar',
    'overrides/mods/GestesDeLaCour-1.0.0.jar',
    'overrides/mods/MaisonRoyale-1.14.0-annoF1-Rangs.jar',
    'overrides/mods/Anno-Galeries-1.0.0.jar',
    'overrides/mods/Anno-Concert-1.1.0.jar',
    'overrides/mods/Anno-Salon-1.0.0.jar',
    'overrides/mods/manteau-royal-hermine-1.8.0.jar',
    'overrides/mods/Pavillon-1.3.0-palais151-maison114.jar',
    'overrides/mods/uniforme-roi-chef-armee-3.5.11.jar',
  ]) {
    assert.equal(names.includes(required), true, `${required} absent du pack courant`);
  }
  for (const prefix of ['Anno-Concert-', 'Anno-Salon-', 'Anno-Galeries-', 'caleche-royale-', 'Chateau_royal_props_', 'Pavillon-', 'MaisonRoyale-', 'Campagne-', 'couronne-saint-edouard-', 'GrandConseil-', 'Menuiseries_du_palais-', 'uniforme-roi-chef-armee-', 'RoyalAppearance-', 'IntimeRoyal-', 'chroniques_crown-']) {
    assert.equal(names.filter(name => name.startsWith('overrides/mods/' + prefix) && name.endsWith('.jar')).length, 1, prefix);
  }
});

test('le pack conserve les armes Siegeworks et le filtre des machines Lightman', () => {
  const { archive, index } = readMrpack(path.join(__dirname, '..', 'assets', config.packFileName));
  assert.ok(index.files.some(file => file.path.startsWith('mods/siegeworks-')));
  const entry = archive.getEntries().find(file => file.entryName.startsWith('overrides/mods/chroniques_crown-'));
  const crown = new AdmZip(entry.getData());
  assert.ok(crown.getEntry('fr/chroniquesrp/crown/LightmansMachinesRestriction.class'));
  assert.equal(crown.getEntry('fr/chroniquesrp/crown/SiegeworksFirearmsRestriction.class'), null);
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
