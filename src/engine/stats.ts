import { Dex } from './sim';
import type { PokemonSet } from './sim';
import { STAT_KEYS } from './dex';
import type { StatKey, Stats } from './dex';

export const MAX_EV = 252;
export const MAX_EV_TOTAL = 510;
export const MAX_IV = 31;

export function natureModifier(nature: string, stat: StatKey): number {
  const n = Dex.natures.get(nature);
  if (n.plus === stat) return 1.1;
  if (n.minus === stat) return 0.9;
  return 1;
}

export function calcStat(stat: StatKey, base: number, iv: number, ev: number, level: number, nature: string, speciesId = ''): number {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100);
  if (stat === 'hp') return speciesId === 'shedinja' ? 1 : core + level + 10;
  return Math.floor((core + 5) * natureModifier(nature, stat));
}

/** Final stats of a set (what the game shows in the summary). */
export function calcStats(set: PokemonSet): Stats {
  const species = Dex.species.get(set.species);
  const out = {} as Stats;
  for (const k of STAT_KEYS) {
    out[k] = calcStat(k, species.baseStats[k], set.ivs?.[k] ?? MAX_IV, set.evs?.[k] ?? 0, set.level || 100, set.nature, species.id);
  }
  return out;
}

export function evTotal(set: PokemonSet): number {
  return STAT_KEYS.reduce((sum, k) => sum + (set.evs?.[k] ?? 0), 0);
}
