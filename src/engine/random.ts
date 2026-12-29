import { Dex, Teams } from './sim';
import type { PokemonSet } from './sim';
import { learnsetOf, pickableSpecies, speciesAbilities } from './dex';
import type { SpeciesEntry } from './dex';
import { suggestMoves } from './movesets';
import { DEFAULT_LEVEL, MAX_TEAM, normalizeSet, statsOf } from './teams';
import { TRAINERS } from '../data/trainers';
import { SCENARIOS } from '../data/scenarios';
import type { Terrain, Weather } from '../data/scenarios';

export type Rng = () => number;

export type RandomStyle = 'competitive' | 'chaos';

export interface RandomTeamOptions {
  size: number;
  /** "competitive" uses Pokémon Showdown's random battle sets; "chaos" picks from the whole dex. */
  style: RandomStyle;
  /** Fixed level for every Pokémon (null: the generator's own level, or 50 for chaos). */
  level: number | null;
  /** Chaos filters: generations (empty = all), legendaries and fully evolved only. */
  gens: number[];
  legendaries: boolean;
  fullyEvolved: boolean;
}

export const DEFAULT_RANDOM_OPTIONS: RandomTeamOptions = {
  size: MAX_TEAM,
  style: 'competitive',
  level: null,
  gens: [],
  legendaries: false,
  fullyEvolved: false,
};

const pick = <T>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

const TYPE_ITEMS: Record<string, string> = {
  Normal: 'Silk Scarf', Fire: 'Charcoal', Water: 'Mystic Water', Electric: 'Magnet', Grass: 'Miracle Seed',
  Ice: 'Never-Melt Ice', Fighting: 'Black Belt', Poison: 'Poison Barb', Ground: 'Soft Sand', Flying: 'Sharp Beak',
  Psychic: 'Twisted Spoon', Bug: 'Silver Powder', Rock: 'Hard Stone', Ghost: 'Spell Tag', Dragon: 'Dragon Fang',
  Dark: 'Black Glasses', Steel: 'Metal Coat', Fairy: 'Fairy Feather',
};
const GENERAL_ITEMS = [
  'Leftovers', 'Life Orb', 'Choice Band', 'Choice Specs', 'Choice Scarf', 'Focus Sash', 'Assault Vest',
  'Rocky Helmet', 'Sitrus Berry', 'Lum Berry', 'Expert Belt', 'Shell Bell', 'Wide Lens', 'Muscle Band',
  'Wise Glasses', 'Scope Lens', 'Weakness Policy', 'Black Sludge', 'Heavy-Duty Boots', 'Safety Goggles',
];

function chaosSet(entry: SpeciesEntry, level: number, rng: Rng): PokemonSet {
  const species = Dex.species.get(entry.name);
  const abilities = speciesAbilities(species);
  const moves = suggestMoves(entry.name, rng);
  const physical = species.baseStats.atk >= species.baseStats.spa;
  const fast = species.baseStats.spe >= 80;
  const bulky = rng() < 0.25;

  const evs = statsOf(0);
  let nature: string;
  if (bulky) {
    evs.hp = 252;
    evs[physical ? 'def' : 'spd'] = 128;
    evs[physical ? 'atk' : 'spa'] = 128;
    nature = physical ? 'Impish' : 'Calm';
  } else {
    evs[physical ? 'atk' : 'spa'] = 252;
    evs[fast ? 'spe' : 'hp'] = 252;
    evs.def = 4;
    nature = physical ? (fast ? 'Jolly' : 'Adamant') : fast ? 'Timid' : 'Modest';
  }

  const firstAttack = moves.map((m) => Dex.moves.get(m)).find((m) => m.category !== 'Status');
  let item: string;
  if (!entry.fullyEvolved && rng() < 0.4) item = 'Eviolite';
  else if (firstAttack && rng() < 0.35) item = TYPE_ITEMS[firstAttack.type] ?? pick(GENERAL_ITEMS, rng);
  else item = pick(GENERAL_ITEMS, rng);

  return normalizeSet({
    species: entry.name,
    level,
    moves,
    ability: abilities.length ? pick(abilities, rng).name : '',
    item,
    nature,
    evs,
    shiny: rng() < 0.04,
    teraType: rng() < 0.5 ? pick(species.types, rng) : pick(Dex.types.all().map((t) => t.name), rng),
  });
}

function chaosPool(opts: RandomTeamOptions): SpeciesEntry[] {
  return pickableSpecies().filter(
    (s) =>
      learnsetOf(s.id) !== null &&
      (opts.gens.length === 0 || opts.gens.includes(s.gen)) &&
      (opts.legendaries || !s.legendary) &&
      (!opts.fullyEvolved || s.fullyEvolved),
  );
}

export function randomTeam(opts: RandomTeamOptions = DEFAULT_RANDOM_OPTIONS, rng: Rng = Math.random): PokemonSet[] {
  const size = Math.min(MAX_TEAM, Math.max(1, opts.size));
  if (opts.style === 'competitive') {
    const generated = Teams.generate('gen9randombattle');
    return generated.slice(0, size).map((s) => normalizeSet(opts.level ? { ...s, level: opts.level } : s));
  }
  const pool = chaosPool(opts);
  const team: PokemonSet[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (team.length < size && pool.length && guard++ < 500) {
    const entry = pick(pool, rng);
    if (used.has(entry.baseSpecies)) continue;
    used.add(entry.baseSpecies);
    team.push(chaosSet(entry, opts.level ?? DEFAULT_LEVEL, rng));
  }
  return team;
}

/** One random Pokémon (used by the "reroll" button of a single slot). */
export function randomMon(opts: RandomTeamOptions = DEFAULT_RANDOM_OPTIONS, rng: Rng = Math.random): PokemonSet {
  return randomTeam({ ...opts, size: 1, style: opts.style }, rng)[0] ?? chaosSet(pickableSpecies()[24], opts.level ?? DEFAULT_LEVEL, rng);
}

export function randomTrainerId(rng: Rng = Math.random, exclude?: string): string {
  const pool = TRAINERS.filter((t) => t.id !== exclude && t.kind !== 'class');
  return pick(pool, rng).id;
}

export interface RandomScenario {
  scenario: string;
  weather: Weather;
  terrain: Terrain;
}

/** A random background; with `fieldEffects` it may also bring the weather/terrain that fits the place. */
export function randomScenario(fieldEffects: boolean, rng: Rng = Math.random): RandomScenario {
  const place = pick(SCENARIOS, rng);
  return {
    scenario: place.id,
    weather: fieldEffects && place.weather && rng() < 0.5 ? place.weather : '',
    terrain: fieldEffects && place.terrain && rng() < 0.4 ? place.terrain : '',
  };
}
