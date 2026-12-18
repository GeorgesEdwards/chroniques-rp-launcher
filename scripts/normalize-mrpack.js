const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');

const [, , sourceArg, destinationArg, versionArg] = process.argv;

if (!sourceArg || !destinationArg || !versionArg) {
  console.error('Usage: node scripts/normalize-mrpack.js <source> <destination> <version>');
  process.exit(1);
}

const source = path.resolve(sourceArg);
const destination = path.resolve(destinationArg);
if (source === destination) throw new Error('La source et la destination doivent être différentes.');
if (!fs.existsSync(source)) throw new Error(`Pack source introuvable : ${source}`);

const input = new AdmZip(source);
const output = new AdmZip();
let indexFound = false;

for (const entry of input.getEntries()) {
  const normalizedName = entry.entryName.replaceAll('\\', '/');
  if (!normalizedName || entry.isDirectory) continue;
  if (normalizedName.startsWith('/') || normalizedName.split('/').includes('..')) {
    throw new Error(`Chemin interdit dans le pack : ${entry.entryName}`);
  }

  let content = entry.getData();
  if (normalizedName === 'modrinth.index.json') {
    const index = JSON.parse(content.toString('utf8'));
    index.versionId = versionArg;
    content = Buffer.from(`${JSON.stringify(index, null, 2)}\n`, 'utf8');
    indexFound = true;
  }
  output.addFile(normalizedName, content);
}

if (!indexFound) throw new Error('modrinth.index.json absent du pack source.');
fs.mkdirSync(path.dirname(destination), { recursive: true });
output.writeZip(destination);
console.log(`Pack normalisé : ${destination}`);
