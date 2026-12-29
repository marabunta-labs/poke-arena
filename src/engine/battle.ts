import { BattleStreams, Dex, Teams } from './sim';
import type { PokemonSet } from './sim';
import { BattleAI } from './ai';
import { BAG, BAG_MOVE, itemWorksOn, registerBagMove } from './bag';
import type { AiLevel } from './ai';
import type { BattleRequest, SideId } from './protocol';
import type { Terrain, Weather } from '../data/scenarios';

export interface TrainerSpec {
  name: string;
  team: PokemonSet[];
}

export type GameType = 'singles' | 'doubles';

export interface BattleSpec {
  player: TrainerSpec;
  /** `ai: null` means a person plays the rival side too. */
  rival: TrainerSpec & { ai: AiLevel | null };
  gameType?: GameType;
  /** Permanent weather/terrain of the arena ('' for none). */
  weather: Weather;
  terrain: Terrain;
  /** Fixed PRNG seed (tests). */
  seed?: [number, number, number, number];
  /** Random source of the rival AI (tests). */
  rng?: () => number;
}

export interface SessionHandlers {
  /** Protocol lines as that side sees them, in order. Without a second person only p1's arrive. */
  onLines(lines: string[], side: SideId): void;
  onRequest(request: BattleRequest, side: SideId): void;
  onError?(message: string, side: SideId): void;
  onEnd?(): void;
}

const WEATHER_LABEL: Record<string, string> = {
  raindance: 'RainDance',
  sunnyday: 'SunnyDay',
  sandstorm: 'Sandstorm',
  snowscape: 'Snowscape',
};
const TERRAIN_LABEL: Record<string, string> = {
  electricterrain: 'Electric Terrain',
  grassyterrain: 'Grassy Terrain',
  mistyterrain: 'Misty Terrain',
  psychicterrain: 'Psychic Terrain',
};

let rulesRegistered = false;

/**
 * Registers one custom rule per weather/terrain. Rules run `onBegin` before the first switch-in,
 * which lets the arena start with a permanent weather or terrain (it ends if something replaces it).
 */
function registerArenaRules(): void {
  if (rulesRegistered) return;
  rulesRegistered = true;
  const rules = (Dex.data as unknown as { Rulesets: Record<string, unknown> }).Rulesets;
  for (const [id, label] of Object.entries(WEATHER_LABEL)) {
    rules[`arena${id}`] = {
      effectType: 'Rule',
      name: `Arena ${id}`,
      onBegin(this: any) {
        this.field.weather = id;
        this.field.weatherState = this.initEffectState({ id, duration: 0 });
        this.add('-weather', label);
      },
    };
  }
  for (const [id, label] of Object.entries(TERRAIN_LABEL)) {
    rules[`arena${id}`] = {
      effectType: 'Rule',
      name: `Arena ${id}`,
      onBegin(this: any) {
        this.field.terrain = id;
        this.field.terrainState = this.initEffectState({ id, duration: 0 });
        this.add('-fieldstart', `move: ${label}`);
      },
    };
  }
}

export function formatIdFor(weather: Weather, terrain: Terrain, gameType: GameType = 'singles'): string {
  const rules = ['!Team Preview'];
  if (weather) rules.push(`Arena ${weather}`);
  if (terrain) rules.push(`Arena ${terrain}`);
  return `gen9${gameType === 'doubles' ? 'doubles' : ''}customgame@@@${rules.join(',')}`;
}

const cleanName = (name: string, fallback: string) => name.replace(/[|\n\r]/g, ' ').trim().slice(0, 18) || fallback;

const startingBag = () => Object.fromEntries(BAG.map((i) => [i.id, i.count]));

export class BattleSession {
  private core = new BattleStreams.BattleStream();
  private streams = BattleStreams.getPlayerStreams(this.core);
  private ai: BattleAI | null;
  private finished = false;
  /** What is left in each trainer's bag. */
  readonly bags: Record<SideId, Record<string, number>> = { p1: startingBag(), p2: startingBag() };

  constructor(
    private spec: BattleSpec,
    private handlers: SessionHandlers,
  ) {
    registerArenaRules();
    registerBagMove();
    this.ai = spec.rival.ai ? new BattleAI(this.streams.p2, spec.rival.ai, 'p2', spec.rng) : null;
  }

  get aiErrors(): string[] {
    return this.ai?.errors ?? [];
  }

  /** Starts the battle: the first lines and the first request arrive through the handlers. */
  start(): void {
    void this.pump('p1');
    if (this.ai) void this.ai.start();
    else void this.pump('p2');
    const { player, rival, weather, terrain, seed, gameType } = this.spec;
    const options = { formatid: formatIdFor(weather, terrain, gameType), ...(seed ? { seed } : {}) };
    const p1 = { name: cleanName(player.name, 'Player'), team: Teams.pack(player.team) };
    const p2 = { name: cleanName(rival.name, 'Rival'), team: Teams.pack(rival.team) };
    void this.streams.omniscient.write(
      [`>start ${JSON.stringify(options)}`, `>player p1 ${JSON.stringify(p1)}`, `>player p2 ${JSON.stringify(p2)}`].join('\n'),
    );
  }

  private async pump(side: SideId): Promise<void> {
    for await (const chunk of this.streams[side]) {
      if (this.finished && side === 'p1') return;
      let batch: string[] = [];
      const flush = () => {
        if (batch.length) this.handlers.onLines(batch, side);
        batch = [];
      };
      for (const line of chunk.split('\n')) {
        if (line.startsWith('|request|')) {
          flush();
          this.handlers.onRequest(JSON.parse(line.slice('|request|'.length)) as BattleRequest, side);
        } else if (line.startsWith('|error|')) {
          flush();
          this.handlers.onError?.(line.slice('|error|'.length), side);
        } else if (line) {
          batch.push(line);
        }
      }
      flush();
    }
    if (side === 'p1' && !this.finished) {
      this.finished = true;
      this.handlers.onEnd?.();
    }
  }

  /** False while that active Pokémon is locked into a move (recharging, Outrage, Encore...). */
  canUseBag(side: SideId = 'p1', position = 0): boolean {
    const user = this.sim(side)?.active[position];
    return !!user && !user.fainted && !user.getLockedMove() && !user.volatiles['encore'];
  }

  private sim(side: SideId) {
    return this.core.battle?.sides[side === 'p1' ? 0 : 1];
  }

  /**
   * `move 1`, `switch 3`, `move 2 -1 terastallize`... one part per active Pokémon, separated by
   * commas. `bag <item> <slot>` uses a bag item on the Pokémon at that position of the request.
   * Returns false, without spending anything, if an item cannot be used.
   */
  choose(choice: string, side: SideId = 'p1'): boolean {
    if (this.finished) return false;
    const parts = choice.split(',').map((p) => p.trim());
    const spent: Record<string, number> = {};
    const uses: { position: number; itemId: string; slot: number }[] = [];
    for (const [position, part] of parts.entries()) {
      const match = /^bag (\S+) (\d+)$/.exec(part);
      if (!match) continue;
      const [, itemId, slot] = match;
      const item = BAG.find((i) => i.id === itemId);
      const target = this.sim(side)?.pokemon[Number(slot)];
      spent[itemId] = (spent[itemId] ?? 0) + 1;
      if (!item || !target || !this.canUseBag(side, position) || spent[itemId] > this.bags[side][itemId]) return false;
      const state = { hp: target.hp, maxHp: target.maxhp, status: target.fainted ? '' : target.status, fainted: target.fainted, active: target.isActive };
      if (!itemWorksOn(item, state)) return false;
      uses.push({ position, itemId, slot: Number(slot) });
    }
    for (const { position, itemId, slot } of uses) {
      const user = this.sim(side)!.active[position] as any;
      user.m.bag = { itemId, slot };
      user.moveSlots = [...user.moveSlots, { id: BAG_MOVE, move: 'Bag Item', pp: 1, maxpp: 1, target: 'self', disabled: false, used: false }];
      this.bags[side][itemId]--;
      parts[position] = `move ${BAG_MOVE}`;
    }
    this.write(this.streams[side], parts.join(', '));
    return true;
  }

  /** Spends the turn (singles) using a bag item on the Pokémon at `slot`. */
  useItem(itemId: string, slot: number): boolean {
    return this.choose(`bag ${itemId} ${slot}`);
  }

  forfeit(side: SideId = 'p1'): void {
    this.write(this.streams.omniscient, `>forcelose ${side}`);
  }

  /** Stops listening (the user left the battle screen). */
  destroy(): void {
    this.finished = true;
    this.ai?.stop();
    void Promise.resolve(this.streams.omniscient.writeEnd()).catch(() => {});
  }

  private write(stream: { write(data: string): unknown }, data: string): void {
    if (this.finished) return;
    try {
      void Promise.resolve(stream.write(data)).catch(() => {});
    } catch {
      // the battle already ended
    }
  }
}
