const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { configurePrism, getPrismPaths, syncMrpack } = require('../src/game-engine');

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anno-settings-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function pack(dir, versionId, overrides, files = []) {
  const zip = new AdmZip();
  zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify({
    formatVersion: 1, game: 'minecraft', versionId, files,
    dependencies: { minecraft: '1.21.1', neoforge: '21.1.268' },
  })));
  for (const [file, value] of Object.entries(overrides)) zip.addFile(file, Buffer.from(value));
  const filename = path.join(dir, versionId + '.mrpack');
  zip.writeZip(filename);
  return filename;
}

test('deux profils gardent leurs propres options pendant deux mises à jour successives', async t => {
  const dir = sandbox(t);
  const defaults = {
    'overrides/options.txt': 'lang:en_us\nfullscreen:false',
    'client-overrides/config/iris.properties': 'enableShaders=true',
    'overrides/optionsshaders.txt': 'shaderPack=default.zip',
    'overrides/shaderpacks/pack.zip.txt': 'QUALITY=HIGH',
    'overrides/servers.dat': 'default',
    'overrides/config/sodium-options.json': '{}',
    'overrides/config/everycomp-client.toml': 'default',
  };
  const initial = pack(dir, '1', {
    ...defaults, 'overrides/mods/previous.jar': 'old',
    'overrides/config/fallingtree.json': '1',
    'overrides/config/worldedit/schematics/hall.schem': '1',
  });
  const updates = ['2', '3'].map(version => pack(dir, version, {
    ...defaults, 'overrides/mods/current.jar': version,
    'overrides/config/fallingtree.json': version,
    'overrides/config/worldedit/schematics/hall.schem': version,
    'overrides/config/new-client.toml': version,
  }));
  for (const [language, fullscreen] of [['fr_fr', true], ['de_de', false]]) {
    const root = path.join(dir, language);
    const { gameDir, instanceDir } = getPrismPaths(root);
    const read = name => fs.readFileSync(path.join(gameDir, name), 'utf8');
    await syncMrpack(initial, root);
    assert.equal(read('options.txt'), defaults['overrides/options.txt']);
    assert.equal(read('config/iris.properties'), 'enableShaders=true');
    const custom = {
      'options.txt': 'lang:' + language + '\r\nfullscreen:' + fullscreen + '\r\nkey_key.forward:key.keyboard.z\r\nresourcePacks:["file/custom.zip"]',
      'config/iris.properties': 'enableShaders=' + fullscreen + '\nshaderPack=' + language + '.zip',
      'optionsshaders.txt': 'shaderPack=' + language + '.zip',
      'shaderpacks/pack.zip.txt': 'QUALITY=' + language,
      'servers.dat': 'my servers', 'config/sodium-options.json': '{"local":true}',
      'config/everycomp-client.toml': 'custom',
    };
    for (const [name, value] of Object.entries(custom)) fs.writeFileSync(path.join(gameDir, name), value);
    const cfg = path.join(instanceDir, 'instance.cfg');
    fs.appendFileSync(cfg, 'OverrideWindow=true\nLaunchMaximized=true\nMinecraftWinWidth=1750\n');
    const before = fs.readFileSync(cfg, 'utf8');
    for (const [i, update] of updates.entries()) {
      await syncMrpack(update, root);
      for (const [name, value] of Object.entries(custom)) assert.equal(read(name), value, name);
      assert.equal(fs.readFileSync(cfg, 'utf8'), before);
      assert.equal(fs.existsSync(path.join(gameDir, 'mods/previous.jar')), false);
      assert.equal(read('mods/current.jar'), String(i + 2));
      assert.equal(read('config/fallingtree.json'), String(i + 2));
      assert.equal(read('config/worldedit/schematics/hall.schem'), String(i + 2));
      assert.equal(read('config/new-client.toml'), '2');
    }
  }
});

test('la migration conserve les anciennes préférences et les packs graphiques retirés du catalogue', async t => {
  const root = sandbox(t);
  const { instanceDir, gameDir } = getPrismPaths(root);
  const names = ['options.txt', 'optionsof.txt', 'servers.dat', 'config/iris.properties',
    'shaderpacks/chosen.zip', 'shaderpacks/chosen.zip.txt', 'resourcepacks/my-pack.zip'];
  for (const name of names) {
    fs.mkdirSync(path.dirname(path.join(gameDir, name)), { recursive: true });
    fs.writeFileSync(path.join(gameDir, name), name);
  }
  const metadata = path.join(instanceDir, '.chroniques-managed.json');
  fs.writeFileSync(metadata, JSON.stringify({ version: 'old', paths: names.map(n => n.replaceAll('/', '\\')) }));
  await syncMrpack(pack(root, 'new', {
    'overrides\\config\\iris.properties': 'reset',
  }, [{ path: 'options.txt', hashes: {}, downloads: [] }]), root);
  for (const name of names) assert.equal(fs.readFileSync(path.join(gameDir, name), 'utf8'), name);
  assert.deepEqual(JSON.parse(fs.readFileSync(metadata, 'utf8')).paths, []);
});

test('les lancements suivants respectent les choix existants du moteur', t => {
  const dir = sandbox(t);
  const cfg = path.join(dir, 'prismlauncher.cfg');
  fs.writeFileSync(cfg, 'Language=it_IT\r\nLaunchMaximized=true\r\nShowConsole=true');
  configurePrism(dir);
  const first = fs.readFileSync(cfg, 'utf8');
  assert.match(first, /^Language=it_IT\r\nLaunchMaximized=true\r\nShowConsole=true\r\n/);
  assert.match(first, /AutomaticJavaDownload=true/);
  configurePrism(dir);
  assert.equal(fs.readFileSync(cfg, 'utf8'), first);
});
