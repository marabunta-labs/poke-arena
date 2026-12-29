import { BattleSession } from '../src/engine/battle';
import type { BattleSpec } from '../src/engine/battle';
import { BattleTracker, chooseAction } from '../src/engine/ai';
import type { AiLevel } from '../src/engine/ai';

/** Small seeded PRNG so failures can be reproduced. */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BattleResult {
  winner: string | null;
  turns: number;
  errors: string[];
  aiErrors: string[];
  lines: string[];
  forfeited: boolean;
}

/** Plays a whole battle where the player side is driven by the same AI code as the rival. */
export function playBattle(spec: BattleSpec, playerLevel: AiLevel, rng: () => number, maxTurns = 250): Promise<BattleResult> {
  return new Promise((resolve, reject) => {
    const tracker = new BattleTracker('p1');
    const result: BattleResult = { winner: null, turns: 0, errors: [], aiErrors: [], lines: [], forfeited: false };
    const timer = setTimeout(() => reject(new Error('battle timeout')), 45_000);
    const session: BattleSession = new BattleSession(spec, {
      onLines(lines) {
        for (const line of lines) {
          result.lines.push(line);
          tracker.feed(line);
          if (line.startsWith('|win|')) result.winner = line.slice('|win|'.length);
          if (line.startsWith('|turn|')) result.turns = Number(line.slice('|turn|'.length));
        }
      },
      onRequest(req) {
        if (req.wait) return;
        if (result.turns > maxTurns && !result.forfeited) {
          result.forfeited = true;
          session.forfeit();
          return;
        }
        session.choose(chooseAction(req, tracker, playerLevel, rng));
      },
      onError(message) {
        result.errors.push(message);
        session.choose('default');
      },
      onEnd() {
        clearTimeout(timer);
        result.aiErrors = session.aiErrors;
        resolve(result);
      },
    });
    session.start();
  });
}
