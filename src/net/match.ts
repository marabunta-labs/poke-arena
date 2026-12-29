// A battle and who is sitting at it. Screens and controllers only see a `Seat`, whether the battle
// runs in this page or on another device (see room.ts).
import { BattleSession } from '../engine/battle';
import { mirrorLine } from '../engine/protocol';
import type { BattleRequest, SideId } from '../engine/protocol';
import { trainerName } from '../data/trainers';
import type { Config } from '../ui/config';

/** What a side is being asked to decide. */
export interface Prompt {
  request: BattleRequest;
  /** Left in the bag. */
  counts: Record<string, number>;
  /** Per active position: whether it can use the bag now. */
  canBag: boolean[];
}

export interface SeatListener {
  /** `replay` marks what happened before subscribing: show it without animating. */
  onLines?(lines: string[], replay?: boolean): void;
  onPrompt?(prompt: Prompt | null): void;
  onError?(message: string): void;
}

export interface Seat {
  side: SideId;
  subscribe(listener: SeatListener): () => void;
  choose(choice: string): void;
  forfeit(): void;
}

/** Fills in the names (they must differ: the simulator announces the winner by name). */
export function withNames(config: Config): Config {
  const player = config.player.name.trim() || trainerName(config.player.trainer, config.lang);
  let rival = config.rival.name.trim() || trainerName(config.rival.trainer, config.lang);
  if (rival === player) rival = `${rival} (2)`;
  return { ...config, player: { ...config.player, name: player }, rival: { ...config.rival, name: rival } };
}

/** The same battle set-up seen from the rival's chair. */
export const mirrorConfig = (config: Config): Config => ({ ...config, player: config.rival, rival: config.player });

interface SideState {
  lines: string[];
  prompt: Prompt | null;
  listeners: Set<SeatListener>;
  /** Someone has already watched: whoever subscribes now is catching up. */
  watched: boolean;
}

const emptySide = (): SideState => ({ lines: [], prompt: null, listeners: new Set(), watched: false });

export class Match {
  private session: BattleSession;
  private sides: Record<SideId, SideState> = { p1: emptySide(), p2: emptySide() };

  /** `config` must come from `withNames`. */
  constructor(config: Config, secondPerson: boolean) {
    this.session = new BattleSession(
      {
        player: { name: config.player.name, team: config.player.team },
        rival: { name: config.rival.name, team: config.rival.team, ai: secondPerson ? null : config.ai },
        gameType: config.gameType,
        weather: config.weather,
        terrain: config.terrain,
      },
      {
        onLines: (lines, side) => {
          this.sides[side].lines.push(...lines);
          this.sides[side].listeners.forEach((l) => l.onLines?.(lines));
        },
        onRequest: (request, side) => {
          this.setPrompt(side, request.wait ? null : {
            request,
            counts: { ...this.session.bags[side] },
            canBag: [0, 1].map((i) => this.session.canUseBag(side, i)),
          });
        },
        onError: (message, side) => {
          this.sides[side].listeners.forEach((l) => l.onError?.(message));
          // A rejected choice has to be asked again.
          const prompt = this.sides[side].prompt ?? this.last[side];
          if (prompt) this.setPrompt(side, { ...prompt });
        },
      },
    );
    this.session.start();
  }

  private last: Record<SideId, Prompt | null> = { p1: null, p2: null };

  private setPrompt(side: SideId, prompt: Prompt | null): void {
    if (prompt) this.last[side] = prompt;
    this.sides[side].prompt = prompt;
    this.sides[side].listeners.forEach((l) => l.onPrompt?.(prompt));
  }

  seat(side: SideId): Seat {
    const state = this.sides[side];
    return {
      side,
      subscribe: (listener) => {
        state.listeners.add(listener);
        if (listener.onLines) {
          if (state.lines.length) listener.onLines([...state.lines], state.watched);
          state.watched = true;
        }
        if (state.prompt) listener.onPrompt?.(state.prompt);
        return () => state.listeners.delete(listener);
      },
      choose: (choice) => {
        const prompt = state.prompt;
        if (!prompt) return;
        this.setPrompt(side, null);
        if (!this.session.choose(choice, side)) {
          state.listeners.forEach((l) => l.onError?.('item'));
          this.setPrompt(side, { ...prompt });
        }
      },
      forfeit: () => {
        this.setPrompt(side, null);
        this.session.forfeit(side);
      },
    };
  }

  destroy(): void {
    this.session.destroy();
  }
}

/** A seat whose screen is drawn from the other chair (the guest on another computer). */
export function mirrored(seat: Seat): Seat {
  return {
    ...seat,
    subscribe: (listener) =>
      seat.subscribe({ ...listener, onLines: (lines, replay) => listener.onLines?.(lines.map(mirrorLine), replay) }),
  };
}
