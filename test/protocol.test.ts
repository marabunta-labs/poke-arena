import { describe, expect, it } from 'vitest';
import { parseCondition, parseDetails, parseIdent, parseLine } from '../src/engine/protocol';

describe('protocol parsing', () => {
  it('parses lines with keyword arguments', () => {
    expect(parseLine('|-damage|p1a: Pikachu|88/110|[from] Recoil')).toEqual({ cmd: '-damage', args: ['p1a: Pikachu', '88/110'], kw: { from: 'Recoil' } });
    expect(parseLine('|move|p1a: A|Tackle|p2a: B|[miss]')).toEqual({ cmd: 'move', args: ['p1a: A', 'Tackle', 'p2a: B'], kw: { miss: true } });
    expect(parseLine('|-damage|p2a: B|3/100|[from] ability: Rough Skin|[of] p1a: A')?.kw).toEqual({ from: 'ability: Rough Skin', of: 'p1a: A' });
    expect(parseLine('not protocol')).toBeNull();
  });

  it('parses idents, details and conditions', () => {
    expect(parseIdent('p2a: Mr. Mime')).toEqual({ side: 'p2', slot: 'a', name: 'Mr. Mime' });
    expect(parseIdent('p1: Bulbasaur')).toEqual({ side: 'p1', slot: '', name: 'Bulbasaur' });
    expect(parseIdent('nonsense')).toBeNull();
    expect(parseDetails('Charizard, L50, F, shiny, tera:Fire')).toEqual({ species: 'Charizard', level: 50, gender: 'F', shiny: true, tera: 'Fire' });
    expect(parseDetails('Magnezone')).toMatchObject({ species: 'Magnezone', level: 100, gender: 'N' });
    expect(parseCondition('45/100 par')).toEqual({ hp: 45, maxHp: 100, status: 'par', fainted: false });
    expect(parseCondition('0 fnt')).toMatchObject({ hp: 0, fainted: true, status: '' });
  });
});
