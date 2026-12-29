import { describe, expect, it } from 'vitest';
import { Dex } from '../src/engine/sim';
import { learnsetOf, pickableSpecies } from '../src/engine/dex';
import { DEFAULT_RANDOM_OPTIONS, randomScenario, randomTeam, randomTrainerId } from '../src/engine/random';
import { normalizeSet } from '../src/engine/teams';
import { evTotal } from '../src/engine/stats';
import { SCENARIOS } from '../src/data/scenarios';
import { TRAINERS, getTrainer } from '../src/data/trainers';
import { mulberry32 } from './helpers';

function expectValid(team: ReturnType<typeof randomTeam>) {
  for (const set of team) {
    expect(normalizeSet(set), set.species).toEqual(set);
    expect(Dex.species.get(set.species).exists).toBe(true);
    expect(set.moves.length).toBeGreaterThan(0);
    expect(set.moves.length).toBeLessThanOrEqual(4);
    expect(evTotal(set)).toBeLessThanOrEqual(510);
  }
}

describe('random teams', () => {
  it('competitive teams use Showdown random battle sets', () => {
    for (let i = 0; i < 20; i++) {
      const team = randomTeam({ ...DEFAULT_RANDOM_OPTIONS, size: 6 });
      expect(team).toHaveLength(6);
      expectValid(team);
    }
    expect(randomTeam({ ...DEFAULT_RANDOM_OPTIONS, size: 3 })).toHaveLength(3);
    expect(randomTeam({ ...DEFAULT_RANDOM_OPTIONS, level: 42 }).every((s) => s.level === 42)).toBe(true);
  });

  it('chaos teams respect the filters', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 30; i++) {
      const team = randomTeam({ size: 6, style: 'chaos', level: 55, gens: [1, 2], legendaries: false, fullyEvolved: true }, rng);
      expect(team).toHaveLength(6);
      expectValid(team);
      const bases = new Set<string>();
      for (const set of team) {
        const entry = pickableSpecies().find((s) => s.name === set.species)!;
        expect([1, 2]).toContain(entry.gen);
        expect(entry.legendary).toBe(false);
        expect(entry.fullyEvolved).toBe(true);
        expect(set.level).toBe(55);
        bases.add(entry.baseSpecies);
        const learn = learnsetOf(entry.id)!;
        for (const m of set.moves) expect(learn.has(Dex.moves.get(m).id), `${set.species} ${m}`).toBe(true);
      }
      expect(bases.size).toBe(6);
    }
  });

  it('chaos teams can include legendaries when asked', () => {
    const rng = mulberry32(8);
    const team = randomTeam({ size: 6, style: 'chaos', level: 70, gens: [], legendaries: true, fullyEvolved: false }, rng);
    expect(team).toHaveLength(6);
  });

  it('returns an empty team when the filters match nothing', () => {
    expect(randomTeam({ size: 6, style: 'chaos', level: 50, gens: [99], legendaries: true, fullyEvolved: false })).toEqual([]);
  });

  it('picks trainers and scenarios', () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 50; i++) {
      const id = randomTrainerId(rng, 'red');
      expect(id).not.toBe('red');
      expect(getTrainer(id)?.kind).not.toBe('class');
      const sc = randomScenario(true, rng);
      expect(SCENARIOS.some((s) => s.id === sc.scenario)).toBe(true);
    }
    expect(randomScenario(false, rng)).toMatchObject({ weather: '', terrain: '' });
  });

  it('has unique trainer ids', () => {
    const ids = TRAINERS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
