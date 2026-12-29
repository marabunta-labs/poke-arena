import { describe, expect, it } from 'vitest';
import { applyLine, emptyView } from '../src/ui/battleView';
import { randomTeam } from '../src/engine/random';
import { mulberry32, playBattle } from './helpers';

const run = (lines: string[]) => lines.reduce((v, l) => applyLine(v, l, 'es', 'Azul'), emptyView());

describe('battle view', () => {
  it('follows HP, status, boosts and fainting', () => {
    const view = run([
      '|switch|p2a: Snorlax|Snorlax, L50, M|100/100',
      '|-boost|p2a: Snorlax|atk|2',
      '|-damage|p2a: Snorlax|40/100 par',
      '|faint|p2a: Snorlax',
    ]);
    expect(view.active.p2a).toMatchObject({ hp: 0, fainted: true, boosts: { atk: 2 } });
    expect(view.fainted).toEqual({ p1: 0, p2: 1 });
    expect(view.log).toContain('Snorlax rival pierde 60% de PS.');
  });

  it('ends with the same winner and faint count as the simulator', async () => {
    const rng = mulberry32(7);
    const result = await playBattle(
      { player: { name: 'Rojo', team: randomTeam() }, rival: { name: 'Azul', team: randomTeam(), ai: 'hard' }, weather: 'raindance', terrain: '', rng },
      'hard',
      rng,
    );
    const view = run(result.lines);
    expect(view.winner).toBe(result.winner);
    expect(view.fainted[view.winner === 'Rojo' ? 'p2' : 'p1']).toBeGreaterThanOrEqual(6);
  });
});
