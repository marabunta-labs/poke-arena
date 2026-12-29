import { describe, expect, it } from 'vitest';
import { DoublesTrackers, chooseDoubles } from '../src/engine/ai';
import { BattleSession } from '../src/engine/battle';
import type { BattleSpec } from '../src/engine/battle';
import { mirrorLine } from '../src/engine/protocol';
import type { SideId } from '../src/engine/protocol';
import { randomTeam } from '../src/engine/random';
import { normalizeSet } from '../src/engine/teams';
import { mulberry32 } from './helpers';

/** Both sides are "people" driven by the doubles AI. */
function play(spec: BattleSpec, rng: () => number) {
  const trackers = { p1: new DoublesTrackers('p1'), p2: new DoublesTrackers('p2') };
  const errors: string[] = [];
  const lines: Record<SideId, string[]> = { p1: [], p2: [] };
  return new Promise<{ errors: string[]; lines: Record<SideId, string[]> }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 30_000);
    const session: BattleSession = new BattleSession(spec, {
      onLines(batch, side) {
        for (const line of batch) {
          lines[side].push(line);
          trackers[side].feed(line);
          if (line.startsWith('|turn|') && Number(line.slice(6)) > 200) session.forfeit();
        }
      },
      onRequest(req, side) {
        if (!req.wait) session.choose(chooseDoubles(req, trackers[side], 'normal', rng), side);
      },
      onError(message, side) {
        if (!message.includes('trapped')) errors.push(`${side}: ${message}`);
        session.choose('default', side);
      },
      onEnd() {
        clearTimeout(timer);
        resolve({ errors, lines });
      },
    });
    session.start();
  });
}

describe('doubles', () => {
  it('two people play whole battles without invalid choices', async () => {
    const rng = mulberry32(31);
    for (let i = 0; i < 12; i++) {
      const size = 2 + (i % 5);
      const opts = { size, style: 'chaos' as const, level: 60, gens: [], legendaries: true, fullyEvolved: true };
      const { errors, lines } = await play(
        { gameType: 'doubles', player: { name: 'A', team: randomTeam(opts, rng) }, rival: { name: 'B', team: randomTeam(opts, rng), ai: null }, weather: '', terrain: '' },
        rng,
      );
      expect(errors, `battle ${i}`).toEqual([]);
      expect(lines.p1.some((l) => l.startsWith('|win|') || l === '|tie')).toBe(true);
      expect(lines.p2.some((l) => l.startsWith('|switch|p2b'))).toBe(true);
    }
  });

  it('each side can use its own bag, and only what it has', async () => {
    const team = () => [normalizeSet({ species: 'Snorlax', level: 50, moves: ['Splash'] }), normalizeSet({ species: 'Snorlax', level: 50, moves: ['Splash'] })];
    const results: boolean[] = [];
    await new Promise<void>((resolve) => {
      let turns = 0;
      const session: BattleSession = new BattleSession(
        { gameType: 'doubles', player: { name: 'A', team: team() }, rival: { name: 'B', team: team(), ai: null }, weather: '', terrain: '' },
        {
          onLines: () => {},
          onRequest: (_, side) => {
            if (side === 'p1') return;
            if (++turns > 1) {
              session.destroy();
              return resolve();
            }
            results.push(session.choose('bag max-potion 0, move 1', 'p2')); // full HP: useless
            results.push(session.choose('bag x-attack 0, bag x-attack 1', 'p2'));
            session.choose('move 1, move 1', 'p1');
          },
        },
      );
      session.start();
    });
    expect(results).toEqual([false, true]);
  });

  it('mirrors a line for the player in the other chair', () => {
    expect(mirrorLine('|move|p1a: Pikachu|Surf|p2b: Onix')).toBe('|move|p2a: Pikachu|Surf|p1b: Onix');
    expect(mirrorLine('|-sidestart|p2: Gary|Reflect')).toBe('|-sidestart|p1: Gary|Reflect');
    expect(mirrorLine('|bagitem|p1|potion|Snorlax|')).toBe('|bagitem|p2|potion|Snorlax|');
  });
});
