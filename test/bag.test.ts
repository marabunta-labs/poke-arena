import { describe, expect, it } from 'vitest';
import { BattleSession } from '../src/engine/battle';
import { parseCondition } from '../src/engine/protocol';
import type { BattleRequest } from '../src/engine/protocol';
import { blankSet, normalizeSet } from '../src/engine/teams';

/** Plays p1 turn by turn with a scripted list of actions and returns every request and line. */
async function script(player: ReturnType<typeof blankSet>[], actions: ((s: BattleSession, r: BattleRequest) => void)[], rival = 'Seismic Toss') {
  const lines: string[] = [];
  const requests: BattleRequest[] = [];
  const errors: string[] = [];
  await new Promise<void>((resolve) => {
    const session: BattleSession = new BattleSession(
      {
        player: { name: 'A', team: player },
        rival: { name: 'B', team: [normalizeSet({ species: 'Blissey', level: 50, moves: [rival] })], ai: 'easy' },
        weather: '', terrain: '', seed: [1, 2, 3, 4],
      },
      {
        onLines: (l) => lines.push(...l),
        onError: (e) => errors.push(e),
        onRequest: (r) => {
          if (r.wait) return;
          requests.push(r);
          const next = actions.shift();
          if (next) setTimeout(() => next(session, r));
          else {
            session.destroy();
            resolve();
          }
        },
      },
    );
    session.start();
  });
  return { lines, requests, errors };
}

const hp = (r: BattleRequest, i = 0) => parseCondition(r.side.pokemon[i].condition);

describe('bag', () => {
  it('heals before the rival attacks, spends the turn and leaves the moves as they were', async () => {
    const { lines, requests, errors } = await script(
      [normalizeSet({ species: 'Snorlax', level: 50, moves: ['Splash'] })],
      [
        (s) => s.choose('move 1'),
        (s) => expect(s.useItem('max-potion', 0)).toBe(true),
      ],
    );
    expect(errors).toEqual([]);
    const full = hp(requests[0]).maxHp;
    expect(hp(requests[1]).hp).toBe(full - 50);
    // healed to full, then Seismic Toss hit again
    expect(hp(requests[2]).hp).toBe(full - 50);
    expect(lines.filter((l) => l.startsWith('|move|p1a'))).toHaveLength(1);
    expect(requests[2].active![0].moves.map((m) => m.id)).toEqual(['splash']);
  });

  it('revives a fainted team mate and refuses useless items', async () => {
    const { requests, errors } = await script(
      [normalizeSet({ species: 'Magikarp', level: 1, moves: ['Splash'] }), blankSet('Snorlax')],
      [
        (s) => {
          expect(s.useItem('revive', 0)).toBe(false);
          expect(s.useItem('potion', 0)).toBe(false);
          s.choose('move 1');
        },
        (s) => s.choose('switch 2'),
        // after the switch Snorlax is in slot 0 and the fainted Magikarp in slot 1
        (s) => expect(s.useItem('max-revive', 1)).toBe(true),
      ],
    );
    expect(errors).toEqual([]);
    expect(hp(requests[2], 1).fainted).toBe(true);
    expect(hp(requests[3], 1).fainted).toBe(false);
  });
});
