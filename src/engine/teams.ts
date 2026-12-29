import { Dex, Teams, toID } from './sim';
import type { PokemonSet } from './sim';
import { STAT_KEYS, TERA_TYPES, genderOptions, speciesAbilities } from './dex';
import type { Stats } from './dex';
import { MAX_EV, MAX_EV_TOTAL, MAX_IV } from './stats';
import { suggestMoves } from './movesets';

export const MAX_TEAM = 6;
export const DEFAULT_LEVEL = 50;
export const MAX_NICKNAME = 12;

export type { PokemonSet };

export function statsOf(value: number): Stats {
  return { hp: value, atk: value, def: value, spa: value, spd: value, spe: value };
}

const clampInt = (n: unknown, min: number, max: number, fallback: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

/** What a species forces on its set (e.g. Giratina-Origin needs the Griseous Core). */
export function speciesRequirements(speciesName: string): { item?: string; ability?: string; move?: string } {
  const s = Dex.species.get(speciesName);
  const item = s.requiredItem ?? s.requiredItems?.[0];
  return { item, ability: s.requiredAbility, move: s.requiredMove };
}

/** Repairs anything wrong in a set (unknown names, out of range numbers...) so the sim accepts it. */
export function normalizeSet(raw: Partial<PokemonSet>): PokemonSet {
  let species = Dex.species.get(raw.species ?? '');
  if (!species.exists) species = Dex.species.get('Pikachu');
  const req = speciesRequirements(species.name);

  const evs = {} as Stats;
  let evLeft = MAX_EV_TOTAL;
  for (const k of STAT_KEYS) {
    evs[k] = Math.min(clampInt(raw.evs?.[k], 0, MAX_EV, 0), evLeft);
    evLeft -= evs[k];
  }
  const ivs = {} as Stats;
  for (const k of STAT_KEYS) ivs[k] = clampInt(raw.ivs?.[k], 0, MAX_IV, MAX_IV);

  const abilities = speciesAbilities(species).map((a) => a.name);
  let ability = Dex.abilities.get(raw.ability ?? '');
  if (req.ability) ability = Dex.abilities.get(req.ability);
  else if (!ability.exists) ability = Dex.abilities.get(abilities[0] ?? '');

  let item = Dex.items.get(raw.item ?? '');
  if (req.item) item = Dex.items.get(req.item);

  const moves: string[] = [];
  for (const m of [...(req.move ? [req.move] : []), ...(raw.moves ?? [])]) {
    const move = Dex.moves.get(m);
    if (move.exists && !moves.includes(move.name) && moves.length < 4) moves.push(move.name);
  }

  const genders = genderOptions(species);
  const gender = genders.length === 1 ? genders[0] : raw.gender === 'M' || raw.gender === 'F' ? raw.gender : '';
  const tera = TERA_TYPES.find((t) => t === raw.teraType) ?? species.types[0];

  return {
    name: String(raw.name ?? '').slice(0, MAX_NICKNAME),
    species: species.name,
    item: item.exists ? item.name : '',
    ability: ability.exists ? ability.name : '',
    moves,
    nature: Dex.natures.get(raw.nature ?? '').exists ? Dex.natures.get(raw.nature ?? '').name : 'Hardy',
    gender,
    evs,
    ivs,
    level: clampInt(raw.level, 1, 100, DEFAULT_LEVEL),
    shiny: !!raw.shiny,
    happiness: clampInt(raw.happiness, 0, 255, 255),
    teraType: tera,
  };
}

/** A new set for a species with a deterministic, sensible moveset. */
export function blankSet(speciesName: string, level = DEFAULT_LEVEL): PokemonSet {
  return normalizeSet({ species: speciesName, level, moves: suggestMoves(speciesName) });
}

export function normalizeTeam(raw: unknown): PokemonSet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Partial<PokemonSet> => !!s && typeof s === 'object')
    .slice(0, MAX_TEAM)
    .map(normalizeSet);
}

export function averageLevel(team: PokemonSet[]): number {
  if (!team.length) return DEFAULT_LEVEL;
  return Math.round(team.reduce((s, m) => s + m.level, 0) / team.length);
}

/** Showdown's text format, so teams can be copied to and from Smogon, Pokémon Showdown, etc. */
export function teamToText(team: PokemonSet[]): string {
  return Teams.export(team.map((s) => ({ ...s, happiness: s.happiness === 255 ? undefined : s.happiness })));
}

export function textToTeam(text: string): PokemonSet[] | null {
  const imported = Teams.import(text);
  if (!imported || !imported.length) return null;
  return normalizeTeam(imported);
}

export function packTeam(team: PokemonSet[]): string {
  return Teams.pack(team);
}

export { toID };
