import { describe, expect, it } from 'vitest';
import { Dex } from '../src/engine/sim';
import { learnsetOf, pickableAbilities, pickableItems, pickableMoves, pickableSpecies } from '../src/engine/dex';
import { calcStats } from '../src/engine/stats';
import { blankSet, normalizeSet, speciesRequirements, teamToText, textToTeam } from '../src/engine/teams';
import { suggestMoves } from '../src/engine/movesets';
import { BattleSession } from '../src/engine/battle';
import type { BattleRequest } from '../src/engine/protocol';
import { mulberry32 } from './helpers';

describe('dex', () => {
  it('lists every pickable Pokémon, move, item and ability', () => {
    expect(pickableSpecies().length).toBeGreaterThan(1100);
    expect(pickableMoves().length).toBeGreaterThan(800);
    expect(pickableItems().length).toBeGreaterThan(400);
    expect(pickableAbilities().length).toBeGreaterThan(280);
    const names = pickableSpecies().map((s) => s.name);
    for (const expected of ['Bulbasaur', 'Pikachu', 'Charizard', 'Raichu-Alola', 'Mewtwo', 'Pecharunt', 'Giratina-Origin']) {
      expect(names).toContain(expected);
    }
    expect(names.some((n) => n.includes('-Gmax'))).toBe(false);
    expect(names.some((n) => n.includes('-Mega'))).toBe(false);
  });

  it('knows what a species can learn', () => {
    const pikachu = learnsetOf('Pikachu');
    expect(pikachu?.has('thunderbolt')).toBe(true);
    expect(pikachu?.has('hydropump')).toBe(false);
    expect(learnsetOf('Raichu')?.has('thunderbolt')).toBe(true);
    // Formes inherit from their base species
    expect(learnsetOf('Rotom-Wash')?.has('thunderbolt')).toBe(true);
    expect(learnsetOf('Smeargle')?.has('flamethrower')).toBe(true);
  });

  it('has a learnset for (almost) every pickable species', () => {
    const missing = pickableSpecies().filter((s) => !learnsetOf(s.id));
    expect(missing.map((s) => s.name)).toEqual([]);
  });
});

describe('stats', () => {
  it('matches the numbers the simulator computes', async () => {
    const team = [
      normalizeSet({ species: 'Garchomp', level: 78, nature: 'Jolly', evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 30, spa: 5, spd: 31, spe: 31 }, moves: ['Earthquake'] }),
      normalizeSet({ species: 'Shedinja', level: 50, nature: 'Adamant', moves: ['Shadow Sneak'] }),
    ];
    const request = await new Promise<BattleRequest>((resolve) => {
      const session = new BattleSession(
        { player: { name: 'A', team }, rival: { name: 'B', team: [blankSet('Pikachu')], ai: 'easy' }, weather: '', terrain: '' },
        { onLines: () => {}, onRequest: (r) => { resolve(r); session.destroy(); } },
      );
      session.start();
    });
    const garchomp = request.side.pokemon[0];
    const stats = calcStats(team[0]);
    expect(Number(garchomp.condition.split('/')[1])).toBe(stats.hp);
    expect(garchomp.stats).toEqual({ atk: stats.atk, def: stats.def, spa: stats.spa, spd: stats.spd, spe: stats.spe });
    expect(calcStats(team[1]).hp).toBe(1);
    expect(request.side.pokemon[1].condition.split('/')[1]).toBe('1');
  });
});

describe('teams', () => {
  it('repairs invalid sets', () => {
    const set = normalizeSet({
      species: 'not a pokemon',
      level: 500,
      moves: ['Flamethrower', 'flamethrower', 'nonsense', 'Tackle', 'Growl', 'Leer', 'Scratch'],
      evs: { hp: 252, atk: 252, def: 252, spa: 252, spd: 252, spe: 252 },
      ivs: { hp: 99, atk: -4, def: 31, spa: 31, spd: 31, spe: 31 },
      nature: 'weird',
      ability: 'nope',
      item: 'nope',
    });
    expect(set.species).toBe('Pikachu');
    expect(set.level).toBe(100);
    expect(set.moves).toEqual(['Flamethrower', 'Tackle', 'Growl', 'Leer']);
    expect(Object.values(set.evs).reduce((a, b) => a + b, 0)).toBe(510);
    expect(set.ivs.hp).toBe(31);
    expect(set.ivs.atk).toBe(0);
    expect(set.nature).toBe('Hardy');
    expect(set.ability).toBe('Static');
    expect(set.item).toBe('');
  });

  it('forces what a species requires', () => {
    expect(speciesRequirements('Giratina-Origin').item).toBe('Griseous Core');
    expect(blankSet('Giratina-Origin').item).toBe('Griseous Core');
    expect(blankSet('Keldeo-Resolute').moves).toContain('Secret Sword');
  });

  it('locks gender for genderless and single-gender species', () => {
    expect(normalizeSet({ species: 'Magnezone', gender: 'M' }).gender).toBe('N');
    expect(normalizeSet({ species: 'Chansey', gender: 'M' }).gender).toBe('F');
    expect(normalizeSet({ species: 'Pikachu', gender: 'F' }).gender).toBe('F');
  });

  it('round-trips through the Showdown text format', () => {
    const team = [
      normalizeSet({ species: 'Pikachu', name: 'Sparky', item: 'Light Ball', level: 60, nature: 'Timid', moves: ['Volt Tackle', 'Surf'], evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 }, shiny: true, teraType: 'Water' }),
      blankSet('Charizard', 80),
    ];
    const back = textToTeam(teamToText(team));
    expect(back).toEqual(team);
  });

  it('imports teams written by hand', () => {
    const team = textToTeam('Garchomp @ Choice Scarf\nAbility: Rough Skin\nLevel: 50\nEVs: 252 Atk / 4 SpD / 252 Spe\nJolly Nature\n- Earthquake\n- Outrage\n');
    expect(team?.[0]).toMatchObject({ species: 'Garchomp', item: 'Choice Scarf', nature: 'Jolly', level: 50, moves: ['Earthquake', 'Outrage'] });
    expect(textToTeam('this is not a team')?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

describe('suggested movesets', () => {
  it('give up to four moves the species can learn, for every species', () => {
    const problems: string[] = [];
    for (const s of pickableSpecies()) {
      const moves = suggestMoves(s.name);
      const learn = learnsetOf(s.id)!;
      if (!moves.length || moves.length > 4) problems.push(`${s.name}: ${moves.length} moves`);
      for (const m of moves) {
        if (!learn.has(Dex.moves.get(m).id)) problems.push(`${s.name}: cannot learn ${m}`);
      }
      if (new Set(moves).size !== moves.length) problems.push(`${s.name}: duplicated moves`);
    }
    expect(problems).toEqual([]);
  });

  it('prefers attacks that match the species', () => {
    const moves = suggestMoves('Charizard');
    expect(moves.length).toBe(4);
    expect(moves.some((m) => Dex.moves.get(m).type === 'Fire' && Dex.moves.get(m).category !== 'Status')).toBe(true);
  });

  it('is deterministic without an rng and varies with one', () => {
    expect(suggestMoves('Gengar')).toEqual(suggestMoves('Gengar'));
    const rng = mulberry32(7);
    const variants = new Set(Array.from({ length: 30 }, () => suggestMoves('Gengar', rng).join()));
    expect(variants.size).toBeGreaterThan(1);
  });
});
