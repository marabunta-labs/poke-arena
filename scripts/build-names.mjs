// Builds src/data/names.es.json: official Spanish names (species, moves, abilities, items, types
// and natures) from the PokeAPI CSV files, matched to Pokémon Showdown ids.
// Run it only when the Showdown data changes: the result is committed.
// Usage: node scripts/build-names.mjs
import { Dex, toID } from '@pkmn/sim';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const ES = '7'; // PokeAPI local_language_id for Spanish

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

async function table(name) {
  const res = await fetch(`${CSV}/${name}.csv`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return parseCsv(await res.text());
}

// identifier ("karate-chop") -> Showdown id ("karatechop")
const slugId = (s) => toID(s);

async function byIdentifier(baseTable, namesTable, idField) {
  const [base, names] = await Promise.all([table(baseTable), table(namesTable)]);
  const identifier = new Map(base.map((r) => [r.id, r.identifier]));
  const out = new Map();
  for (const r of names) {
    if (r.local_language_id !== ES || !r.name) continue;
    const slug = identifier.get(r[idField]);
    if (slug) out.set(slugId(slug), r.name);
  }
  return out;
}

const report = {};
function pick(kind, ids, source) {
  const out = {};
  const missing = [];
  for (const id of ids) {
    const name = source.get(id);
    if (name) out[id] = name;
    else missing.push(id);
  }
  report[kind] = missing;
  return out;
}

const speciesNames = new Map(
  (await table('pokemon_species_names'))
    .filter((r) => r.local_language_id === ES && r.name)
    .map((r) => [Number(r.pokemon_species_id), r.name]),
);
const nums = [...new Set(Dex.species.all().filter((s) => s.exists && s.num > 0).map((s) => s.num))].sort((a, b) => a - b);
const species = {};
const missingSpecies = [];
for (const n of nums) {
  if (speciesNames.has(n)) species[n] = speciesNames.get(n);
  else missingSpecies.push(n);
}
report.species = missingSpecies;

const moves = await byIdentifier('moves', 'move_names', 'move_id');
// Showdown spells it "Vise Grip", PokeAPI "vice-grip".
if (moves.has('vicegrip')) moves.set('visegrip', moves.get('vicegrip'));
const abilities = await byIdentifier('abilities', 'ability_names', 'ability_id');
const items = await byIdentifier('items', 'item_names', 'item_id');
const types = await byIdentifier('types', 'type_names', 'type_id');
const natures = await byIdentifier('natures', 'nature_names', 'nature_id');

const out = {
  species,
  moves: pick('moves', Dex.moves.all().filter((m) => !m.isZ && !m.isMax).map((m) => m.id), moves),
  abilities: pick('abilities', Dex.abilities.all().map((a) => a.id), abilities),
  items: pick('items', Dex.items.all().map((i) => i.id), items),
  types: pick('types', Dex.types.all().map((t) => toID(t.name)), types),
  natures: pick('natures', Dex.natures.all().map((n) => n.id), natures),
};

await writeFile(join(ROOT, 'src/data/names.es.json'), JSON.stringify(out));
for (const [kind, missing] of Object.entries(report)) {
  console.log(`${kind}: ${Object.keys(out[kind]).length} names, ${missing.length} without Spanish name`);
  if (missing.length && missing.length < 60) console.log('  ', missing.join(', '));
}
