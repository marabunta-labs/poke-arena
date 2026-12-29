// Builds src/generated/learnsets.json: for every species, the moves it can learn in any game
// (own learnset + pre-evolutions + the base forme, like Showdown's getFullLearnset), encoded as
// sorted, delta-encoded indexes into a shared move list. Derived offline from @pkmn/sim.
// Usage: node scripts/build-data.mjs
import { Dex } from '@pkmn/sim';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'src/generated');

const moves = Dex.moves.all().map((m) => m.id).sort();
const moveIndex = new Map(moves.map((id, i) => [id, i]));

function fullLearnset(species) {
  const ids = new Set();
  const seen = new Set();
  let s = species;
  while (s && s.exists && !seen.has(s.id)) {
    seen.add(s.id);
    const data = Dex.species.getLearnsetData(s.id);
    if (data.learnset) for (const id of Object.keys(data.learnset)) ids.add(id);
    if (s.changesFrom) s = Dex.species.get(s.changesFrom);
    else if (s.prevo) s = Dex.species.get(s.prevo);
    else if (!ids.size && s.baseSpecies !== s.name) s = Dex.species.get(s.baseSpecies);
    else break;
  }
  return ids;
}

const species = {};
for (const s of Dex.species.all()) {
  if (!s.exists || s.num <= 0 || ['CAP', 'Custom', 'Future'].includes(s.isNonstandard)) continue;
  const indexes = [...fullLearnset(s)]
    .map((id) => moveIndex.get(id))
    .filter((i) => i !== undefined)
    .sort((a, b) => a - b);
  if (!indexes.length) continue;
  species[s.id] = indexes.map((v, i) => (i === 0 ? v : v - indexes[i - 1]));
}

await mkdir(OUT_DIR, { recursive: true });
await writeFile(join(OUT_DIR, 'learnsets.json'), JSON.stringify({ moves, species }));
console.log(`learnsets: ${Object.keys(species).length} species, ${moves.length} moves`);
