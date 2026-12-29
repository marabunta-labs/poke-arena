import { Dex, toID } from './sim';
import type { Move, Species } from './sim';
import { STAT_KEYS, typeMultiplier } from './dex';
import type { Stats } from './dex';
import { calcStat } from './stats';
import { isFainted, parseCondition, parseDetails, parseIdent, parseLine } from './protocol';
import type { BattleRequest, RequestMon, SideId } from './protocol';

export type AiLevel = 'easy' | 'normal' | 'hard';
type Rng = () => number;

// ---------------------------------------------------------------------------------------------
// What the AI has seen of the battle (it only gets the same protocol a human player would see).
// ---------------------------------------------------------------------------------------------

interface Tracked {
  species: string;
  level: number;
  hp: number; // percentage, as the simulator reports the rival's HP
  status: string;
  boosts: Record<string, number>;
  volatiles: Set<string>;
  tera?: string;
}

const effectId = (text: string | undefined) => toID((text ?? '').replace(/^(move|ability|item|condition): /, ''));

export class BattleTracker {
  foe: Tracked | null = null;
  myBoosts: Record<string, number> = {};
  myVolatiles = new Set<string>();
  weather = '';
  terrain = '';
  sideConditions: Record<SideId, Set<string>> = { p1: new Set(), p2: new Set() };
  turn = 0;
  lastMove = '';
  turnsActive = 0;
  foeLeft = 0;

  constructor(readonly me: SideId) {}

  private get foeSide(): SideId {
    return this.me === 'p1' ? 'p2' : 'p1';
  }

  feed(line: string): void {
    const msg = parseLine(line);
    if (!msg) return;
    const { cmd, args } = msg;
    const who = parseIdent(args[0]);
    const mine = who?.side === this.me;
    switch (cmd) {
      case 'switch':
      case 'drag': {
        if (!who) break;
        const d = parseDetails(args[1]);
        const c = parseCondition(args[2]);
        if (mine) {
          this.myBoosts = {};
          this.myVolatiles = new Set();
          this.turnsActive = 0;
        } else {
          this.foe = {
            species: d.species,
            level: d.level,
            hp: c.maxHp ? (c.hp / c.maxHp) * 100 : 100,
            status: c.status,
            boosts: {},
            volatiles: new Set(),
          };
        }
        break;
      }
      case 'detailschange':
      case '-formechange':
        if (who && !mine && this.foe) this.foe.species = parseDetails(args[1]).species;
        break;
      case '-damage':
      case '-heal':
      case '-sethp':
        if (who && !mine && this.foe) {
          const c = parseCondition(args[1]);
          this.foe.hp = c.maxHp ? (c.hp / c.maxHp) * 100 : 0;
          if (c.status) this.foe.status = c.status;
        }
        break;
      case '-status':
        if (who && !mine && this.foe) this.foe.status = args[1] ?? '';
        break;
      case '-curestatus':
        if (who && !mine && this.foe) this.foe.status = '';
        break;
      case '-boost':
      case '-unboost':
      case '-setboost': {
        if (!who) break;
        const target = mine ? this.myBoosts : this.foe?.boosts;
        if (!target) break;
        const amount = Number(args[2]) || 0;
        const stat = args[1];
        if (cmd === '-setboost') target[stat] = amount;
        else target[stat] = Math.max(-6, Math.min(6, (target[stat] ?? 0) + (cmd === '-boost' ? amount : -amount)));
        break;
      }
      case '-clearallboost':
        this.myBoosts = {};
        if (this.foe) this.foe.boosts = {};
        break;
      case '-start':
      case '-end': {
        if (!who) break;
        const set = mine ? this.myVolatiles : this.foe?.volatiles;
        const id = effectId(args[1]);
        if (set) (cmd === '-start' ? set.add(id) : set.delete(id));
        break;
      }
      case '-terastallize':
        if (who && !mine && this.foe) this.foe.tera = args[1];
        break;
      case '-sidestart':
      case '-sideend': {
        const side = parseIdent(args[0])?.side;
        if (!side) break;
        const id = effectId(args[1]);
        if (cmd === '-sidestart') this.sideConditions[side].add(id);
        else this.sideConditions[side].delete(id);
        break;
      }
      case '-weather':
        if (!msg.kw.upkeep) this.weather = args[0] === 'none' ? '' : toID(args[0]);
        break;
      case '-fieldstart':
      case '-fieldend': {
        const id = effectId(args[0]);
        if (id.endsWith('terrain')) this.terrain = cmd === '-fieldstart' ? id : '';
        break;
      }
      case 'move':
        if (mine) {
          this.lastMove = toID(args[1]);
          this.turnsActive++;
        }
        break;
      case 'faint':
        if (who && !mine) {
          this.foe = null;
          this.foeLeft = Math.max(0, this.foeLeft - 1);
        }
        break;
      case 'teamsize':
        if (args[0] !== this.me) this.foeLeft = Number(args[1]) || 0;
        break;
      case 'turn':
        this.turn = Number(args[0]) || this.turn;
        break;
      default:
    }
  }

  get foeSideConditions(): Set<string> {
    return this.sideConditions[this.foeSide];
  }

  get mySideConditions(): Set<string> {
    return this.sideConditions[this.me];
  }
}

// ---------------------------------------------------------------------------------------------
// Damage estimation
// ---------------------------------------------------------------------------------------------

interface Combatant {
  species: Species;
  level: number;
  types: string[];
  stats: Stats;
  hpFrac: number;
  status: string;
  boosts: Record<string, number>;
  ability: string;
}

const boostMult = (stage = 0) => (stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage));

function estimateStats(species: Species, level: number): Stats {
  const out = {} as Stats;
  for (const k of STAT_KEYS) out[k] = calcStat(k, species.baseStats[k], 31, 85, level, 'Hardy', species.id);
  return out;
}

function foeCombatant(t: Tracked): Combatant {
  const species = Dex.species.get(t.species);
  return {
    species,
    level: t.level,
    types: t.tera && t.tera !== 'Stellar' ? [t.tera] : [...species.types],
    stats: estimateStats(species, t.level),
    hpFrac: Math.max(0.01, t.hp / 100),
    status: t.status,
    boosts: t.boosts,
    ability: '',
  };
}

function myCombatant(mon: RequestMon, boosts: Record<string, number>): Combatant {
  const d = parseDetails(mon.details);
  const species = Dex.species.get(d.species);
  const c = parseCondition(mon.condition);
  const base = estimateStats(species, d.level);
  const stats: Stats = { ...base, ...(mon.stats ?? {}), hp: c.maxHp || base.hp };
  return {
    species,
    level: d.level,
    types: mon.terastallized && mon.terastallized !== 'Stellar' ? [mon.terastallized] : [...species.types],
    stats,
    hpFrac: c.maxHp ? c.hp / c.maxHp : 0,
    status: c.status,
    boosts,
    ability: toID(mon.ability ?? mon.baseAbility ?? ''),
  };
}

const speedOf = (c: Combatant) => c.stats.spe * boostMult(c.boosts.spe) * (c.status === 'par' ? 0.5 : 1);

const IMMUNITY_ABILITIES: Record<string, string> = {
  levitate: 'Ground', flashfire: 'Fire', waterabsorb: 'Water', stormdrain: 'Water', dryskin: 'Water',
  voltabsorb: 'Electric', lightningrod: 'Electric', motordrive: 'Electric', sapsipper: 'Grass', eartheater: 'Ground',
};

function basePowerOf(move: Move): number {
  let bp = move.basePower;
  if (!bp && typeof move.basePowerCallback === 'function') bp = 70;
  if (move.multihit) bp *= Array.isArray(move.multihit) ? 3 : move.multihit;
  return bp;
}

/** Expected damage of an attack as a fraction of the defender's max HP (average roll, no crit). */
function damageFraction(att: Combatant, move: Move, def: Combatant, weather: string, typeOverride?: string): number {
  if (move.category === 'Status') return 0;
  const type = typeOverride ?? move.type;
  if (IMMUNITY_ABILITIES[def.ability] === type) return 0;
  const mult = typeMultiplier(type, def.types);
  if (!mult) return 0;
  if (typeof move.damage === 'number') return move.damage / def.stats.hp;
  if (move.damage === 'level') return att.level / def.stats.hp;
  if (move.ohko) return 0.3;
  const bp = basePowerOf(move);
  if (!bp) return 0;
  const physical = move.category === 'Physical';
  const A = (physical ? att.stats.atk : att.stats.spa) * boostMult(att.boosts[physical ? 'atk' : 'spa']);
  const defStat = physical || move.overrideDefensiveStat === 'def' ? 'def' : 'spd';
  const D = def.stats[defStat] * boostMult(def.boosts[defStat]);
  let dmg = Math.floor(Math.floor((Math.floor((2 * att.level) / 5 + 2) * bp * A) / D) / 50) + 2;
  dmg *= att.types.includes(type) ? (att.ability === 'adaptability' ? 2 : 1.5) : 1;
  dmg *= mult;
  if (physical && att.status === 'brn' && att.ability !== 'guts') dmg *= 0.5;
  if (weather === 'raindance') dmg *= type === 'Water' ? 1.5 : type === 'Fire' ? 0.5 : 1;
  if (weather === 'sunnyday') dmg *= type === 'Fire' ? 1.5 : type === 'Water' ? 0.5 : 1;
  return (dmg * 0.925) / def.stats.hp;
}

/** How much of `me`'s max HP the foe's best STAB hit would take (a generic 80 power attack). */
function dangerFrom(foe: Combatant, me: Combatant, weather: string): number {
  const generic = { category: 'Physical', basePower: 80, type: 'Normal', id: 'generic' } as unknown as Move;
  let best = 0;
  for (const type of foe.types) {
    for (const category of ['Physical', 'Special'] as const) {
      const attack = foe.stats[category === 'Physical' ? 'atk' : 'spa'];
      const bias = attack >= foe.stats[category === 'Physical' ? 'spa' : 'atk'] ? 1 : 0.5;
      best = Math.max(best, bias * damageFraction(foe, { ...generic, category, type } as Move, me, weather));
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Move scoring
// ---------------------------------------------------------------------------------------------

const HAZARDS = ['stealthrock', 'spikes', 'toxicspikes', 'stickyweb'];
const SCREENS = ['reflect', 'lightscreen', 'auroraveil'];
const STATUS_IMMUNE_TYPES: Record<string, string> = { par: 'Electric', brn: 'Fire', psn: 'Poison', tox: 'Poison', frz: 'Ice' };

interface Context {
  me: Combatant;
  foe: Combatant | null;
  tracker: BattleTracker;
  foeAlive: number;
  level: AiLevel;
}

function scoreStatusMove(move: Move, ctx: Context): number {
  const { me, foe, tracker } = ctx;
  const foeTracked = tracker.foe;
  if (move.heal || move.id === 'rest' || move.id === 'wish') {
    if (move.id === 'rest') return me.hpFrac < 0.45 && me.status !== 'slp' ? 0.7 : 0;
    return me.hpFrac < 0.5 ? 0.9 : me.hpFrac < 0.7 ? 0.35 : 0;
  }
  if (move.status && foe && foeTracked) {
    if (foeTracked.status) return 0;
    const immune = STATUS_IMMUNE_TYPES[move.status];
    if (immune && foe.types.includes(immune)) return 0;
    if (typeMultiplier(move.type, foe.types) === 0 && move.category === 'Status' && move.id === 'thunderwave') return 0;
    if (move.flags?.powder && foe.types.includes('Grass')) return 0;
    const acc = move.accuracy === true ? 1 : move.accuracy / 100;
    const value = move.status === 'slp' ? 0.75 : move.status === 'par' ? (speedOf(foe) >= speedOf(me) ? 0.65 : 0.4) : move.status === 'brn' ? (foe.stats.atk >= foe.stats.spa ? 0.55 : 0.3) : 0.4;
    return value * acc;
  }
  if (move.boosts && (move.target === 'self' || move.self?.boosts)) {
    const boosts = move.boosts ?? {};
    const keys = Object.keys(boosts).filter((k) => (boosts[k as keyof typeof boosts] ?? 0) > 0);
    if (!keys.length) return 0.05;
    if (keys.every((k) => (me.boosts[k] ?? 0) >= 2)) return 0.03;
    const danger = foe ? dangerFrom(foe, me, tracker.weather) : 0;
    if (me.hpFrac < 0.55 || danger >= me.hpFrac * 0.9) return 0.08;
    return 0.5;
  }
  if (move.boosts && foe) {
    const keys = Object.keys(move.boosts);
    return keys.some((k) => (foe.boosts[k] ?? 0) <= -2) ? 0.03 : 0.22;
  }
  if (move.sideCondition) {
    const id = toID(move.sideCondition);
    if (HAZARDS.includes(id)) return !tracker.foeSideConditions.has(id) && ctx.foeAlive > 1 && tracker.turn <= 8 ? 0.55 : 0;
    if (SCREENS.includes(id)) return !tracker.mySideConditions.has(id) && (id !== 'auroraveil' || tracker.weather === 'snowscape') ? 0.4 : 0;
    if (id === 'tailwind') return tracker.mySideConditions.has(id) ? 0 : 0.35;
    return 0.08;
  }
  if (move.volatileStatus) {
    const id = toID(move.volatileStatus);
    if (id === 'leechseed') return foe && !foe.types.includes('Grass') && !foeTracked?.volatiles.has('leechseed') ? 0.5 : 0;
    if (id === 'substitute') return me.hpFrac > 0.55 && !tracker.myVolatiles.has('substitute') ? 0.3 : 0;
    if (id === 'confusion') return foeTracked && !foeTracked.volatiles.has('confusion') ? 0.3 : 0;
    if (id === 'yawn') return foeTracked && !foeTracked.status ? 0.4 : 0;
    if (move.stallingMove || id === 'protect') return tracker.lastMove === move.id ? 0 : 0.12;
    return 0.12;
  }
  if (move.weather) return tracker.weather === toID(move.weather) ? 0 : 0.35;
  if (move.terrain) return tracker.terrain === toID(move.terrain) ? 0 : 0.25;
  return 0.08;
}

function scoreMove(move: Move, ctx: Context): number {
  const { me, foe, tracker } = ctx;
  if (move.category === 'Status') return scoreStatusMove(move, ctx);
  if (!foe) return 0.3;
  if (['fakeout', 'firstimpression'].includes(move.id) && tracker.turnsActive > 1) return 0;
  const acc = move.accuracy === true ? 1 : move.accuracy / 100;
  const frac = damageFraction(me, move, foe, tracker.weather) * acc;
  let score = Math.min(frac, foe.hpFrac);
  const kills = frac >= foe.hpFrac * 0.95;
  if (kills) score += 0.4 * acc;
  if (move.priority > 0 && kills) score += 0.3;
  if (move.recoil) score *= 0.92;
  if (move.self?.boosts && Object.values(move.self.boosts).some((b) => (b ?? 0) < 0)) score *= 0.88;
  if (move.flags?.recharge) score *= 0.7;
  if (move.flags?.charge) score *= 0.7;
  if (move.selfdestruct) score *= me.hpFrac < 0.25 ? 0.9 : 0.35;
  if (move.drain && me.hpFrac < 0.7) score *= 1.1;
  return score;
}

// ---------------------------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------------------------

const NOISE: Record<AiLevel, number> = { easy: 1, normal: 0.22, hard: 0.06 };

function bestAttackScore(mon: Combatant, moves: string[], ctx: Context): number {
  let best = 0;
  for (const id of moves) {
    const m = Dex.moves.get(id);
    if (m.category !== 'Status') best = Math.max(best, scoreMove(m, { ...ctx, me: mon }));
  }
  return best;
}

function matchupScore(mon: RequestMon, ctx: Context, tracker: BattleTracker): number {
  const c = myCombatant(mon, {});
  const foe = ctx.foe;
  if (!foe) return c.hpFrac;
  const attack = bestAttackScore(c, mon.moves, { ...ctx, me: c });
  const danger = dangerFrom(foe, c, tracker.weather);
  const faster = speedOf(c) > speedOf(foe) ? 0.1 : 0;
  return attack - danger + faster + (c.hpFrac - 1) * 0.3;
}

export function chooseAction(req: BattleRequest, tracker: BattleTracker, level: AiLevel, rng: Rng): string {
  const team = req.side.pokemon;
  const bench = team
    .map((mon, i) => ({ mon, index: i + 1 }))
    .filter((c) => !c.mon.active && !isFainted(c.mon));
  const foeTracked = tracker.foe;
  const foe = foeTracked ? foeCombatant(foeTracked) : null;
  const foeAlive = tracker.foeLeft || 6;

  const pickBench = (): string => {
    if (!bench.length) return 'default';
    if (level === 'easy' || !foe) return `switch ${bench[Math.floor(rng() * bench.length)].index}`;
    const ctx: Context = { me: myCombatant(bench[0].mon, {}), foe, tracker, foeAlive, level };
    const ranked = bench
      .map((c) => ({ c, score: matchupScore(c.mon, ctx, tracker) + (rng() * 2 - 1) * NOISE[level] * 0.3 }))
      .sort((a, b) => b.score - a.score);
    return `switch ${ranked[0].c.index}`;
  };

  if (req.forceSwitch) return pickBench();
  const active = req.active?.[0];
  const activeMon = team.find((m) => m.active);
  if (!active || !activeMon) return 'default';

  const usable = active.moves.map((m, i) => ({ m, index: i + 1 })).filter((c) => !c.m.disabled && c.m.pp !== 0);
  if (!usable.length) return 'move 1';

  const me = myCombatant(activeMon, tracker.myBoosts);
  const ctx: Context = { me, foe, tracker, foeAlive, level };

  let chosenIndex: number;
  if (level === 'easy') {
    const weights = usable.map((c) => (Dex.moves.get(c.m.id).category === 'Status' ? 1 : 2.5));
    let roll = rng() * weights.reduce((a, b) => a + b, 0);
    chosenIndex = usable[usable.length - 1].index;
    for (let i = 0; i < usable.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        chosenIndex = usable[i].index;
        break;
      }
    }
  } else {
    const scored = usable.map((c) => {
      const move = Dex.moves.get(c.m.id);
      return { c, move, score: scoreMove(move, ctx) * (1 + (rng() * 2 - 1) * NOISE[level]) };
    });
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];

    // Consider a switch when the current matchup is bad and a team mate fits much better.
    const canSwitch = !active.trapped && !active.maybeTrapped && bench.length > 0 && foe && !req.noCancel;
    if (canSwitch && tracker.turnsActive >= 1) {
      const current = matchupScore(activeMon, ctx, tracker);
      const options = bench.map((b) => ({ b, score: matchupScore(b.mon, ctx, tracker) })).sort((a, b) => b.score - a.score);
      const gap = options[0].score - current;
      const threshold = level === 'hard' ? 0.45 : 0.7;
      const chance = level === 'hard' ? 0.65 : 0.35;
      if (best.score < 0.5 && gap > threshold && rng() < chance) return `switch ${options[0].b.index}`;
    }
    chosenIndex = best.c.index;
    const chosenMove = best.move;

    let suffix = '';
    if (active.canMegaEvo) suffix = ' mega';
    else if (chosenMove.category !== 'Status') {
      const options: string[] = [];
      if (active.canTerastallize) options.push(' terastallize');
      if (active.canZMove?.[best.c.index - 1]) options.push(' zmove');
      const chance = level === 'hard' ? 0.5 : 0.25;
      suffix = options.find(() => rng() < chance) ?? '';
    }
    return `move ${chosenIndex}${suffix}`;
  }

  let suffix = '';
  if (active.canMegaEvo && rng() < 0.5) suffix = ' mega';
  return `move ${chosenIndex}${suffix}`;
}

// ---------------------------------------------------------------------------------------------
// Doubles
// ---------------------------------------------------------------------------------------------

const SLOTS = ['a', 'b'];
/** Move targets for which the player has to say who. */
export const CHOSEN_TARGETS = ['normal', 'any', 'adjacentFoe', 'adjacentAlly', 'adjacentAllyOrSelf'];

/** One singles tracker for every (my Pokémon, rival Pokémon) pair of a doubles battle. */
export class DoublesTrackers {
  readonly pairs: BattleTracker[][];

  constructor(private me: SideId) {
    this.pairs = SLOTS.map(() => SLOTS.map(() => new BattleTracker(me)));
  }

  feed(line: string): void {
    const who = parseIdent(parseLine(line)?.args[0]);
    this.pairs.forEach((row, mine) =>
      row.forEach((tracker, foe) => {
        if (who?.slot && who.slot !== SLOTS[who.side === this.me ? mine : foe]) return;
        tracker.feed(line);
      }),
    );
  }
}

/** Both actives' choices, each attacking the rival it can hurt the most. */
export function chooseDoubles(req: BattleRequest, trackers: DoublesTrackers, level: AiLevel, rng: Rng): string {
  const team = req.side.pokemon;
  const taken = new Set<number>();
  const pickSwitch = (): string => {
    const bench = team.map((mon, i) => ({ mon, index: i + 1 })).filter((c) => !c.mon.active && !isFainted(c.mon) && !taken.has(c.index));
    if (!bench.length) return 'pass';
    const { index } = bench[Math.floor(rng() * bench.length)];
    taken.add(index);
    return `switch ${index}`;
  };
  if (req.forceSwitch) return req.forceSwitch.map((must) => (must ? pickSwitch() : 'pass')).join(', ');

  let teraUsed = false;
  return (req.active ?? [])
    .map((active, position) => {
      const mon = team[position];
      if (!mon || isFainted(mon)) return 'pass';
      const options: { choice: string; score: number }[] = [];
      active.moves.forEach((m, i) => {
        if (m.disabled || m.pp === 0) return;
        const move = Dex.moves.get(m.id);
        const scores = trackers.pairs[position].map((tracker) => {
          if (!tracker.foe) return 0;
          const foe = foeCombatant(tracker.foe);
          return scoreMove(move, { me: myCombatant(mon, tracker.myBoosts), foe, tracker, foeAlive: tracker.foeLeft || 4, level });
        });
        const target = m.target ?? 'self';
        const noise = () => 1 + (rng() * 2 - 1) * NOISE[level];
        if (target === 'adjacentAlly') options.push({ choice: `move ${i + 1} -${position === 0 ? 2 : 1}`, score: 0.02 });
        else if (target === 'adjacentAllyOrSelf') options.push({ choice: `move ${i + 1} -${position + 1}`, score: 0.05 });
        else if (CHOSEN_TARGETS.includes(target)) {
          scores.forEach((score, foe) => {
            if (trackers.pairs[position][foe].foe) options.push({ choice: `move ${i + 1} ${foe + 1}`, score: score * noise() });
          });
        } else {
          // Spread moves count both rivals (and lose points if they also hit the partner).
          const total = scores[0] + scores[1];
          const spread = move.category !== 'Status' && ['allAdjacent', 'allAdjacentFoes'].includes(target);
          const value = spread ? total * 0.75 - (target === 'allAdjacent' ? 0.3 : 0) : Math.max(...scores);
          options.push({ choice: `move ${i + 1}`, score: value * noise() });
        }
      });
      if (!options.length) return 'move 1';
      options.sort((a, b) => b.score - a.score);
      const best = level === 'easy' ? options[Math.floor(rng() * options.length)] : options[0];
      let suffix = '';
      if (active.canMegaEvo) suffix = ' mega';
      else if (active.canTerastallize && !teraUsed && level === 'hard' && rng() < 0.3) {
        suffix = ' terastallize';
        teraUsed = true;
      }
      return best.choice + suffix;
    })
    .join(', ');
}

// ---------------------------------------------------------------------------------------------
// Player driving a stream
// ---------------------------------------------------------------------------------------------

export interface PlayerStream {
  [Symbol.asyncIterator](): AsyncIterator<string>;
  write(data: string): unknown;
}

export class BattleAI {
  private tracker: BattleTracker;
  private pairs: DoublesTrackers;
  private lastRequest: BattleRequest | null = null;
  private retried = false;
  private stopped = false;
  /** Choices the simulator rejected (the AI retries with the default choice). */
  readonly errors: string[] = [];

  constructor(
    private stream: PlayerStream,
    private level: AiLevel,
    side: SideId = 'p2',
    private rng: Rng = Math.random,
  ) {
    this.tracker = new BattleTracker(side);
    this.pairs = new DoublesTrackers(side);
  }

  stop(): void {
    this.stopped = true;
  }

  private send(choice: string): void {
    if (this.stopped) return;
    try {
      void Promise.resolve(this.stream.write(choice)).catch(() => {});
    } catch {
      // the battle was closed while the AI was thinking
    }
  }

  async start(): Promise<void> {
    for await (const chunk of this.stream) {
      if (this.stopped) return;
      let request: BattleRequest | null = null;
      let rejected = false;
      for (const line of chunk.split('\n')) {
        if (line.startsWith('|request|')) {
          request = JSON.parse(line.slice('|request|'.length)) as BattleRequest;
        } else if (line.startsWith('|error|')) {
          this.errors.push(line.slice('|error|'.length));
          rejected = true;
        } else {
          this.tracker.feed(line);
          this.pairs.feed(line);
        }
      }
      // A rejected choice normally comes with an updated request (e.g. "trapped"); otherwise fall back once.
      if (rejected && !request && this.lastRequest && !this.retried) {
        this.retried = true;
        this.send('default');
      }
      if (request && !request.wait) {
        this.lastRequest = request;
        this.retried = false;
        let choice = 'default';
        try {
          const doubles = (request.active?.length ?? request.forceSwitch?.length ?? 1) > 1;
          choice = doubles ? chooseDoubles(request, this.pairs, this.level, this.rng) : chooseAction(request, this.tracker, this.level, this.rng);
        } catch {
          choice = 'default';
        }
        this.send(choice);
      }
    }
  }
}
