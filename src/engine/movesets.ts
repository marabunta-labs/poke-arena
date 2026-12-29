import { Dex } from './sim';
import type { Move } from './sim';
import { learnsetOf } from './dex';

type Rng = () => number;

// Moves that look strong on paper but are unreliable or situational for an automatic moveset.
const AVOID = new Set([
  'fakeout', 'firstimpression', 'focuspunch', 'dreameater', 'lastresort', 'belch', 'steelroller', 'synchronoise',
  'spitup', 'swallow', 'stockpile', 'explosion', 'selfdestruct', 'mistyexplosion', 'finalgambit', 'memento',
  'healingwish', 'lunardance', 'trick', 'switcheroo', 'counter', 'mirrorcoat', 'metalburst', 'bide', 'snore',
  'sleeptalk', 'nightmare', 'upperhand', 'poltergeist', 'steelbeam', 'mindblown', 'chloroblast', 'hyperspacefury',
  'naturalgift', 'present', 'splash', 'celebrate', 'holdhands', 'happyhour', 'struggle', 'dragonrage',
  'sonicboom', 'seismictoss', 'nightshade', 'superfang', 'naturesmadness', 'ruination', 'endeavor', 'psywave',
]);

const SETUP_PHYSICAL = ['swordsdance', 'dragondance', 'bulkup', 'shellsmash', 'bellydrum', 'curse', 'honeclaws', 'howl'];
const SETUP_SPECIAL = ['nastyplot', 'calmmind', 'quiverdance', 'shellsmash', 'tailglow', 'geomancy', 'amnesia'];
const RECOVERY = ['recover', 'roost', 'softboiled', 'slackoff', 'moonlight', 'morningsun', 'synthesis', 'shoreup', 'milkdrink', 'wish', 'rest'];
const UTILITY = ['protect', 'substitute', 'toxic', 'willowisp', 'thunderwave', 'stealthrock', 'spikes', 'leechseed', 'reflect', 'lightscreen', 'knockoff', 'uturn', 'voltswitch', 'defog', 'rapidspin'];

function damageScore(m: Move, types: readonly string[], preferred: 'Physical' | 'Special'): number {
  if (m.category === 'Status' || AVOID.has(m.id)) return 0;
  let power = m.basePower || (m.damage ? 30 : 0);
  if (!power || m.ohko) return 0;
  if (m.multihit) power *= Array.isArray(m.multihit) ? (m.multihit[0] + m.multihit[1]) / 2 : m.multihit;
  let score = power * (m.accuracy === true ? 1 : m.accuracy / 100);
  if (m.category !== preferred) score *= 0.35;
  if (types.includes(m.type)) score *= 1.5;
  if (m.flags.recharge || m.flags.charge) score *= 0.6;
  if (m.selfdestruct || m.mindBlownRecoil) score = 0;
  if (m.self?.volatileStatus === 'lockedmove') score *= 0.8;
  if (m.self?.boosts && Object.values(m.self.boosts).some((b) => (b ?? 0) < 0)) score *= 0.75;
  return score;
}

function pickWeighted<T>(items: T[], weight: (item: T) => number, rng: Rng): T {
  const total = items.reduce((s, i) => s + weight(i), 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= weight(item);
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

/**
 * Picks up to four sensible moves from everything a species can learn: the best STAB attacks,
 * one coverage move and one setup/recovery/utility move. With `rng` the choice is randomised
 * (still weighted towards good moves); without it the result is deterministic.
 */
export function suggestMoves(speciesName: string, rng?: Rng): string[] {
  const species = Dex.species.get(speciesName);
  const learn = learnsetOf(species.id);
  if (!learn) return [];
  const moves = [...learn].map((id) => Dex.moves.get(id)).filter((m) => m.exists && !m.isZ && !m.isMax);
  const preferred = species.baseStats.atk >= species.baseStats.spa ? 'Physical' : 'Special';
  const scored = moves
    .map((move) => ({ move, score: damageScore(move, species.types, preferred) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const chosen: Move[] = [];
  const has = (m: Move) => chosen.some((c) => c.id === m.id);
  const add = (m?: Move) => {
    if (m && !has(m) && chosen.length < 4) chosen.push(m);
  };
  const choose = (pool: { move: Move; score: number }[]) => {
    const avail = pool.filter((p) => !has(p.move));
    if (!avail.length) return undefined;
    if (!rng) return avail[0].move;
    return pickWeighted(avail.slice(0, 6), (p) => p.score * p.score, rng).move;
  };

  // Two attacks of the user's own types (different types when possible).
  const stab = scored.filter((s) => species.types.includes(s.move.type));
  add(choose(stab));
  const firstType = chosen[0]?.type;
  add(choose(stab.filter((s) => s.move.type !== firstType)) ?? choose(stab));
  // Coverage: strong attack of another type.
  const coverage = scored.filter((s) => !species.types.includes(s.move.type) && s.score >= 45);
  add(choose(coverage));
  // Setup / recovery / utility.
  const setup = preferred === 'Physical' ? SETUP_PHYSICAL : SETUP_SPECIAL;
  const statusPool = [...setup, ...RECOVERY, ...UTILITY].filter((id) => learn.has(id));
  if (statusPool.length) {
    const pick = rng ? statusPool[Math.floor(rng() * Math.min(statusPool.length, 6))] : statusPool[0];
    add(Dex.moves.get(pick));
  }
  // Fill what is left with the next best attacks, then anything learnable.
  while (chosen.length < 4) {
    const next = choose(scored);
    if (!next) break;
    add(next);
  }
  for (const m of moves) {
    if (chosen.length >= 4) break;
    if (!AVOID.has(m.id) && m.num > 0) add(m);
  }
  return chosen.map((m) => m.name);
}
