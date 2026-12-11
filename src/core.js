function normalizeVersion(value) {
  return String(value || '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(left, right) {
  const a = normalizeVersion(left);
  const b = normalizeVersion(right);
  const size = Math.max(a.length, b.length);
  for (let index = 0; index < size; index += 1) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

module.exports = { compareVersions };
