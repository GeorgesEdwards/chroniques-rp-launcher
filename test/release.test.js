const test = require('node:test');
const assert = require('node:assert/strict');
const { validateManifest } = require('../src/release');

const sha = 'a'.repeat(64);

test('valide un manifeste de distribution HTTPS', () => {
  const manifest = validateManifest({
    schemaVersion: 1,
    generatedAt: '2026-12-11T00:00:00.000Z',
    launcher: { version: '1.2.0', fileName: 'launcher.exe', url: 'https://example.test/launcher.exe', sha256: sha },
    pack: { version: '0.9.1', fileName: 'pack.mrpack', url: 'https://example.test/pack.mrpack', sha256: sha },
  });
  assert.equal(manifest.launcher.version, '1.2.0');
  assert.equal(manifest.pack.fileName, 'pack.mrpack');
});

test('refuse une URL de téléchargement non chiffrée', () => {
  assert.throws(() => validateManifest({
    schemaVersion: 1,
    launcher: { version: '1.2.0', fileName: 'launcher.exe', url: 'http://example.test/launcher.exe', sha256: sha },
    pack: { version: '0.9.1', fileName: 'pack.mrpack', url: 'https://example.test/pack.mrpack', sha256: sha },
  }), /HTTPS/);
});
