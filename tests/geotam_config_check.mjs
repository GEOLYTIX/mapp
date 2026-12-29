// Self-contained Node check for GEOTAM JSON validity and S6 plugin references.
// Run from repository root: node tests/geotam_config_check.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const geotamFiles = walk('geotam');
const jsonFiles = geotamFiles.filter((f) => f.endsWith('.json')).sort();
assert.ok(jsonFiles.length > 0, 'Expected GEOTAM JSON files');

for (const file of jsonFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  assert.doesNotThrow(() => JSON.parse(raw), `Invalid JSON in ${file}`);
}

const workspace = JSON.parse(fs.readFileSync('geotam/workspace.json', 'utf8'));
const plugins = workspace.locale?.plugins ?? [];
const syncPlugins = workspace.locale?.syncPlugins ?? [];

for (const ref of plugins) {
  const rel = ref.replace(/^\$\{MAPP\}\//, '');
  assert.ok(fs.existsSync(rel), `Missing plugin referenced in geotam/workspace.json: ${ref} (${rel})`);
}

assert.equal(
  plugins.some((p) => p.includes('dark_mode.js')),
  false,
  'Stale external dark_mode.js should not be listed in geotam/workspace.json plugins',
);
assert.equal(
  syncPlugins.includes('dark_mode'),
  true,
  'Built-in dark_mode should remain in geotam/workspace.json syncPlugins',
);
assert.equal(
  syncPlugins.includes('screenshot'),
  false,
  'Unloaded screenshot plugin should not be listed in geotam/workspace.json syncPlugins',
);
assert.ok(
  syncPlugins.indexOf('tabulator') !== -1 &&
    syncPlugins.indexOf('toolbar_queryparams') > syncPlugins.indexOf('tabulator'),
  'toolbar_queryparams must follow tabulator in syncPlugins',
);

const flood = JSON.parse(fs.readFileSync('geotam/flood_impact.json', 'utf8'));
const floodDv = flood.infoj.find((e) => e.query === 'flood_impact_query');
assert.ok(floodDv?.toolbar?.flood_queryparams, 'flood_impact.json should use dedicated flood_queryparams toolbar key');

console.log(
  `geotam_config_check.mjs: PASSED (${jsonFiles.length} JSON files parsed, ${plugins.length} plugin paths verified)`,
);
