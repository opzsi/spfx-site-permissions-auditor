'use strict';
// Fails when package.json and config/package-solution.json disagree on the version,
// so the .sppkg version always matches the npm version (x.y.z -> x.y.z.0).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const sol = JSON.parse(fs.readFileSync(path.join(root, 'config', 'package-solution.json'), 'utf8'));
const expected = pkg.version + '.0';
const problems = [];
if (sol.solution.version !== expected) { problems.push('solution.version is ' + sol.solution.version + ', expected ' + expected); }
(sol.solution.features || []).forEach(function (f) {
  if (f.version !== expected) { problems.push('feature "' + f.title + '" version is ' + f.version + ', expected ' + expected); }
});
if (problems.length) { console.error('Version mismatch:\n  ' + problems.join('\n  ')); process.exit(1); }
console.log('Versions match: ' + pkg.version + ' / ' + expected);
