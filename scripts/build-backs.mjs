// Downloads the trainer back sprites (from the pret decompilations) and the bag item icons
// (from PokeAPI) into public/. They are Nintendo's art: not committed.
// Usage: node scripts/build-backs.mjs   (runs before every build)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
async function fetchFile(repo, path) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${path}`);
  if (!res.ok) throw new Error(`${repo}/${path}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Makes the background colour (palette entry 0) of an indexed PNG transparent, if it is not yet. */
function transparent(png) {
  if (png.includes('tRNS')) return png;
  const plte = png.indexOf('PLTE') - 4;
  const end = plte + 12 + png.readUInt32BE(plte);
  const body = Buffer.from([0x74, 0x52, 0x4e, 0x53, 0]); // "tRNS", alpha 0 for entry 0
  const chunk = Buffer.alloc(13);
  chunk.writeUInt32BE(1, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), 9);
  return Buffer.concat([png.subarray(0, end), chunk, png.subarray(end)]);
}

const emerald = (name) => ['pret/pokeemerald', `graphics/trainers/back_pics/${name}.png`];
const platinum = (name) => ['pret/pokeplatinum', `res/graphics/battle/trainer_backs/${name}.png`];
const BACKS = {
  red: emerald('red'), leaf: emerald('leaf'), brendan: emerald('brendan'), may: emerald('may'),
  wally: emerald('wally'), steven: emerald('steven'),
  lucas: platinum('lucas_dp'), dawn: platinum('dawn_dp'), barry: platinum('barry_dp'), cheryl: platinum('cheryl'),
  buck: platinum('buck'), riley: platinum('riley'), marley: platinum('marley'), mira: platinum('mira'),
};
const ITEMS = [
  'potion', 'super-potion', 'hyper-potion', 'max-potion', 'full-restore', 'full-heal', 'revive', 'max-revive',
  'x-attack', 'x-defense', 'x-sp-atk', 'x-sp-def', 'x-speed', 'poke-ball',
];

mkdirSync(join(ROOT, 'public/backs'), { recursive: true });
mkdirSync(join(ROOT, 'public/bag'), { recursive: true });
async function save(file, repo, path, convert = (png) => png) {
  const out = join(ROOT, 'public', file);
  if (!existsSync(out)) writeFileSync(out, convert(await fetchFile(repo, path)));
}

await Promise.all([
  ...Object.entries(BACKS).map(([id, [repo, path]]) => save(`backs/${id}.png`, repo, path, transparent)),
  ...ITEMS.map((id) => save(`bag/${id}.png`, 'PokeAPI/sprites', `sprites/items/${id}.png`)),
]);
console.log(`backs: ${Object.keys(BACKS).length} trainers, ${ITEMS.length} item icons`);
