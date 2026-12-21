const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { getPrismPaths, memoryState, saveMemory, syncMrpack } = require('../src/game-engine');

const gib = 1024 ** 3;
function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'anno-ram-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('installation existante : proposition puis confirmation unique, réglages indépendants', t => {
  const root = sandbox(t);
  const { instanceDir } = getPrismPaths(root);
  fs.mkdirSync(instanceDir, { recursive: true });
  const cfg = path.join(instanceDir, 'instance.cfg');
  const previous = '[General]\r\nLang=fr\r\nMaxMemAlloc=8192\r\nOverrideMemory=false\r\nMinMemAlloc=1024\r\n';
  fs.writeFileSync(cfg, previous);
  assert.deepEqual(memoryState(root, 31.84 * gib), {
    min: 8, max: 28, total: 32, recommended: 14, confirmed: false, gb: 8,
  });
  assert.equal(fs.readFileSync(cfg, 'utf8'), previous);
  const saved = saveMemory(root, 11, 32 * gib);
  assert.equal(saved.confirmed, true);
  assert.deepEqual(memoryState(root, 32 * gib), saved);
  assert.equal(fs.readFileSync(cfg, 'utf8'), previous.replace('8192', '11264').replace('false', 'true'));
  assert.equal(memoryState(sandbox(t), 32 * gib).confirmed, false);
  saveMemory(root, 12, 32 * gib);
  assert.equal(memoryState(root, 32 * gib).gb, 12);
});

test('valeurs invalides refusées, baisse de RAM et fichier illisible redemandent le choix', t => {
  const root = sandbox(t);
  for (const gb of [7, 8.5, 29, '10', NaN, null]) {
    assert.throws(() => saveMemory(root, gb, 32 * gib), /Choisissez/);
  }
  saveMemory(root, 24, 32 * gib);
  assert.equal(memoryState(root, 16 * gib).confirmed, false);
  fs.writeFileSync(path.join(root, 'memory.json'), '{');
  for (const total of [6, 8, 12]) {
    assert.deepEqual(memoryState(root, total * gib), {
      min: 8, max: 8, total, recommended: 8, confirmed: false, gb: 8,
    });
  }
});

test('première installation et mise à jour réappliquent le choix de RAM sans toucher au plein écran', async t => {
  const root = sandbox(t);
  const cfg = path.join(getPrismPaths(root).instanceDir, 'instance.cfg');
  saveMemory(root, 8);
  assert.equal(fs.existsSync(cfg), false);
  for (const versionId of ['1', '2']) {
    const zip = new AdmZip();
    zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify({
      formatVersion: 1, game: 'minecraft', versionId, files: [],
      dependencies: { minecraft: '1.21.1', neoforge: '21.1.268' },
    })));
    const file = path.join(root, versionId + '.mrpack');
    zip.writeZip(file);
    await syncMrpack(file, root);
    const text = fs.readFileSync(cfg, 'utf8');
    assert.match(text, /^MaxMemAlloc=8192$/m);
    assert.match(text, /^OverrideMemory=true$/m);
    assert.doesNotMatch(text, /undefined|MaxMemAlloc=6144/);
    assert.equal(memoryState(root).confirmed, true);
    if (versionId === '1') {
      fs.writeFileSync(cfg, '[General]\nLaunchMaximized=true\nMinMemAlloc=10240\nMaxMemAlloc=6144\nMaxMemAlloc=6144\n');
    } else {
      assert.match(text, /^LaunchMaximized=true$/m);
      assert.match(text, /^MinMemAlloc=1024$/m);
    }
  }
});
