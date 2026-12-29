import learnsetJson from '../generated/learnsets.json';
import { Dex, toID } from './sim';
import type { Item, Move, Species } from './sim';

export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type Stats = Record<StatKey, number>;

export const TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground',
  'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
] as const;
export const TERA_TYPES = [...TYPES, 'Stellar'] as const;

const EXCLUDED = ['CAP', 'Custom', 'Future'];

export interface SpeciesEntry {
  id: string;
  name: string;
  num: number;
  gen: number;
  forme: string;
  baseSpecies: string;
  types: string[];
  baseStats: Stats;
  bst: number;
  legendary: boolean;
  fullyEvolved: boolean;
}

function isPickableSpecies(s: Species): boolean {
  return (
    s.exists &&
    s.num > 0 &&
    !EXCLUDED.includes(s.isNonstandard ?? '') &&
    !s.battleOnly &&
    !s.isCosmeticForme &&
    !s.name.includes('-Gmax')
  );
}

let speciesCache: SpeciesEntry[] | null = null;

/** Every Pokémon that can be picked in the team builder (about 1,200 with alternate formes). */
export function pickableSpecies(): SpeciesEntry[] {
  if (speciesCache) return speciesCache;
  speciesCache = Dex.species
    .all()
    .filter(isPickableSpecies)
    .map((s) => {
      const bs = s.baseStats as Stats;
      return {
        id: s.id,
        name: s.name,
        num: s.num,
        gen: s.gen,
        forme: s.forme,
        baseSpecies: s.baseSpecies,
        types: [...s.types],
        baseStats: bs,
        bst: STAT_KEYS.reduce((sum, k) => sum + bs[k], 0),
        legendary: (s.tags ?? []).some((t) => ['Sub-Legendary', 'Restricted Legendary', 'Mythical'].includes(t)),
        fullyEvolved: !s.evos.some((e) => Dex.species.get(e).exists),
      };
    })
    .sort((a, b) => a.num - b.num || Number(!!a.forme) - Number(!!b.forme) || a.name.localeCompare(b.name));
  return speciesCache;
}

export function getSpecies(name: string): Species {
  return Dex.species.get(name);
}

export interface MoveEntry {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  accuracy: number | true;
  pp: number;
  priority: number;
  shortDesc: string;
}

function isPickableMove(m: Move): boolean {
  if (!m.exists || m.isZ || m.isMax || m.id === 'struggle' || m.id === 'recharge') return false;
  if (m.id.startsWith('hiddenpower') && m.id !== 'hiddenpower') return false;
  return !['CAP', 'Future', 'Gmax', 'Unobtainable'].includes(m.isNonstandard ?? '') && m.num > 0;
}

let moveCache: MoveEntry[] | null = null;

export function pickableMoves(): MoveEntry[] {
  if (moveCache) return moveCache;
  moveCache = Dex.moves
    .all()
    .filter(isPickableMove)
    .map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type,
      category: m.category,
      basePower: m.basePower,
      accuracy: m.accuracy,
      pp: m.pp,
      priority: m.priority,
      shortDesc: m.shortDesc,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return moveCache;
}

export interface ItemEntry {
  id: string;
  name: string;
  shortDesc: string;
}

function isPickableItem(i: Item): boolean {
  return i.exists && i.num !== undefined && !['CAP', 'Future', 'Unobtainable', 'Legends'].includes(i.isNonstandard ?? '');
}

let itemCache: ItemEntry[] | null = null;

export function pickableItems(): ItemEntry[] {
  if (itemCache) return itemCache;
  itemCache = Dex.items
    .all()
    .filter(isPickableItem)
    .map((i) => ({ id: i.id, name: i.name, shortDesc: i.shortDesc }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return itemCache;
}

export interface AbilityEntry {
  id: string;
  name: string;
  shortDesc: string;
}

let abilityCache: AbilityEntry[] | null = null;

export function pickableAbilities(): AbilityEntry[] {
  if (abilityCache) return abilityCache;
  abilityCache = Dex.abilities
    .all()
    .filter((a) => a.exists && a.id !== 'noability' && !['CAP', 'Future'].includes(a.isNonstandard ?? ''))
    .map((a) => ({ id: a.id, name: a.name, shortDesc: a.shortDesc }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return abilityCache;
}

export interface NatureEntry {
  id: string;
  name: string;
  plus?: StatKey;
  minus?: StatKey;
}

export function natures(): NatureEntry[] {
  return Dex.natures
    .all()
    .map((n) => ({ id: n.id, name: n.name, plus: n.plus as StatKey | undefined, minus: n.minus as StatKey | undefined }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Abilities of a species in slot order: [ability 1, ability 2, hidden ability]. */
export function speciesAbilities(s: Species): { name: string; hidden: boolean }[] {
  const out: { name: string; hidden: boolean }[] = [];
  const abilities = s.abilities as unknown as Record<string, string | undefined>;
  for (const key of ['0', '1', 'H', 'S']) {
    const name = abilities[key];
    if (name && !out.some((a) => a.name === name)) out.push({ name, hidden: key === 'H' });
  }
  return out;
}

/** Genders this species can have (genderless and single-gender species have exactly one). */
export function genderOptions(s: Species): ('M' | 'F' | 'N')[] {
  return s.gender ? [s.gender as 'M' | 'F' | 'N'] : ['M', 'F'];
}

// --- Learnsets -----------------------------------------------------------------------------

interface LearnsetFile {
  moves: string[];
  species: Record<string, number[]>;
}

const learnsets = learnsetJson as unknown as LearnsetFile;
const learnsetCache = new Map<string, Set<string>>();
const ANY_MOVE_SPECIES = new Set(['smeargle']);

/** Move ids a species can learn in any game (null when the species has no learnset data). */
export function learnsetOf(speciesName: string): Set<string> | null {
  const id = toID(speciesName);
  const cached = learnsetCache.get(id);
  if (cached) return cached;
  let set: Set<string> | null = null;
  if (ANY_MOVE_SPECIES.has(id)) {
    set = new Set(pickableMoves().map((m) => m.id).filter((m) => m !== 'chatter'));
  } else if (learnsets.species[id]) {
    set = new Set();
    let acc = 0;
    learnsets.species[id].forEach((delta, i) => {
      acc = i === 0 ? delta : acc + delta;
      set!.add(learnsets.moves[acc]);
    });
  }
  if (set) learnsetCache.set(id, set);
  return set;
}

// --- Types ---------------------------------------------------------------------------------

/** Damage multiplier of a move type against a defender's types (0, 0.25, 0.5, 1, 2, 4). */
export function typeMultiplier(moveType: string, defenderTypes: readonly string[]): number {
  if (!Dex.getImmunity(moveType, defenderTypes as string[])) return 0;
  return 2 ** Dex.getEffectiveness(moveType, defenderTypes as string[]);
}
