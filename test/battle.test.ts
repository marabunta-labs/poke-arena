import { describe, expect, it } from 'vitest';
import { BattleSession } from '../src/engine/battle';
import type { BattleSpec } from '../src/engine/battle';
import type { AiLevel } from '../src/engine/ai';
import { randomTeam } from '../src/engine/random';
import { blankSet, normalizeSet, teamToText } from '../src/engine/teams';
import { mulberry32, playBattle } from './helpers';

const LEVELS: AiLevel[] = ['easy', 'normal', 'hard'];
// BATTLES=20 npm test  ->  a much longer random stress run
const SCALE = Number(process.env.BATTLES ?? 1);

function spec(player: ReturnType<typeof randomTeam>, rival: ReturnType<typeof randomTeam>, ai: AiLevel, rng: () => number): BattleSpec {
  return { player: { name: 'Player', team: player }, rival: { name: 'Rival', team: rival, ai }, weather: '', terrain: '', rng };
}

async function check(label: string, s: BattleSpec, playerLevel: AiLevel, rng: () => number) {
  const result = await playBattle(s, playerLevel, rng);
  const context = `${label}\n--- player ---\n${teamToText(s.player.team)}\n--- rival ---\n${teamToText(s.rival.team)}`;
  // Being "trapped" by an unrevealed ability is the only rejection a player can legitimately get.
  const unexpected = (errors: string[]) => errors.filter((e) => !e.includes('trapped'));
  expect(unexpected(result.errors), `${context}\nplayer errors`).toEqual([]);
  expect(unexpected(result.aiErrors), `${context}\nrival errors`).toEqual([]);
  expect(result.winner !== null || result.forfeited || result.lines.some((l) => l === '|tie'), `${context}\nno result`).toBe(true);
  return result;
}

describe('battles between AIs', () => {
  it('finish without invalid choices (competitive random teams, every difficulty)', async () => {
    const rng = mulberry32(1234);
    for (let i = 0; i < 18 * SCALE; i++) {
      const level = LEVELS[i % 3];
      const other = LEVELS[(i + 1) % 3];
      const s = spec(randomTeam({ size: 6, style: 'competitive', level: null, gens: [], legendaries: false, fullyEvolved: false }), randomTeam(), level, rng);
      await check(`competitive #${i} (${other} vs ${level})`, s, other, rng);
    }
  });

  it('finish without invalid choices (chaos teams with the whole dex)', async () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 24 * SCALE; i++) {
      const opts = { size: 1 + (i % 6), style: 'chaos' as const, level: 30 + ((i * 7) % 70), gens: [], legendaries: true, fullyEvolved: i % 2 === 0 };
      const s = spec(randomTeam(opts, rng), randomTeam({ ...opts, size: 6 - (i % 6) }, rng), LEVELS[i % 3], rng);
      await check(`chaos #${i}`, s, LEVELS[(i + 2) % 3], rng);
    }
  });

  it('can use Mega Evolution, Z-Moves and Terastallization', async () => {
    const rng = mulberry32(5);
    const cases: [string, ReturnType<typeof normalizeSet>, string][] = [
      ['mega', normalizeSet({ species: 'Charizard', item: 'Charizardite X', level: 60, moves: ['Flare Blitz', 'Dragon Claw'] }), '|-mega|'],
      ['z-move', normalizeSet({ species: 'Pikachu', item: 'Electrium Z', level: 60, moves: ['Thunderbolt', 'Quick Attack'] }), '|-zpower|'],
      ['tera', normalizeSet({ species: 'Garchomp', level: 60, teraType: 'Fire', moves: ['Earthquake', 'Outrage'] }), '|-terastallize|'],
    ];
    for (const [label, mon, marker] of cases) {
      let seen = false;
      for (let i = 0; i < 10 && !seen; i++) {
        const r = await check(`${label} #${i}`, spec([mon], [blankSet('Shuckle', 100)], 'hard', rng), 'hard', rng);
        seen = r.lines.some((l) => l.startsWith(marker));
      }
      expect(seen, `${label} was never used`).toBe(true);
    }
  });
});

describe('arena and session', () => {
  it('starts with the weather and terrain of the scenario', async () => {
    const lines: string[] = [];
    await new Promise<void>((resolve) => {
      const session: BattleSession = new BattleSession(
        { player: { name: 'A', team: [blankSet('Pikachu')] }, rival: { name: 'B', team: [blankSet('Snorlax')], ai: 'easy' }, weather: 'raindance', terrain: 'electricterrain' },
        {
          onLines: (l) => lines.push(...l),
          onRequest: () => {
            session.destroy();
            resolve();
          },
        },
      );
      session.start();
    });
    expect(lines).toContain('|-weather|RainDance');
    expect(lines).toContain('|-fieldstart|move: Electric Terrain');
    expect(lines.findIndex((l) => l.startsWith('|-weather|'))).toBeLessThan(lines.findIndex((l) => l.startsWith('|switch|')));
  });

  it('lets the player forfeit', async () => {
    const lines: string[] = [];
    await new Promise<void>((resolve) => {
      let forfeited = false;
      const session: BattleSession = new BattleSession(
        { player: { name: 'A', team: [blankSet('Pikachu')] }, rival: { name: 'Gary', team: [blankSet('Snorlax')], ai: 'easy' }, weather: '', terrain: '' },
        {
          onLines: (l) => lines.push(...l),
          onRequest: () => {
            if (!forfeited) {
              forfeited = true;
              session.forfeit();
            }
          },
          onEnd: resolve,
        },
      );
      session.start();
    });
    expect(lines).toContain('|win|Gary');
  });

  it('reports invalid choices without breaking the battle', async () => {
    const errors: string[] = [];
    await new Promise<void>((resolve) => {
      let step = 0;
      const session: BattleSession = new BattleSession(
        { player: { name: 'A', team: [blankSet('Snorlax', 50)] }, rival: { name: 'B', team: [blankSet('Snorlax', 50)], ai: 'easy' }, weather: '', terrain: '' },
        {
          onLines: () => {},
          onRequest: () => {
            step++;
            if (step === 1) session.choose('move 9');
            else {
              session.destroy();
              resolve();
            }
          },
          onError: (m) => {
            errors.push(m);
            session.choose('move 1');
          },
          // the battle may also end in that very turn
          onEnd: resolve,
        },
      );
      session.start();
    });
    expect(errors.length).toBe(1);
    expect(errors[0]).toContain('Invalid choice');
  });
});
