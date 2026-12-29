import { useState } from 'react';
import {
  STAT_KEYS, TERA_TYPES, genderOptions, getSpecies, learnsetOf, natures, pickableAbilities, pickableItems, pickableMoves, speciesAbilities,
} from '../engine/dex';
import { MAX_EV, MAX_EV_TOTAL, MAX_IV, calcStats, evTotal } from '../engine/stats';
import { suggestMoves } from '../engine/movesets';
import { MAX_NICKNAME, blankSet, normalizeSet, speciesRequirements, toID } from '../engine/teams';
import type { PokemonSet } from '../engine/teams';
import { abilityName, itemName, moveName, natureName, speciesName, typeName } from '../i18n/names';
import type { Lang } from '../i18n/names';
import type { Strings } from './i18n';
import { STAT_LABEL } from './battleView';
import { Modal, MonSprite, SearchList, TypeBadge } from './shared';
import { SpeciesPicker } from './SpeciesPicker';

type Picking = { kind: 'species' } | { kind: 'item' } | { kind: 'move'; slot: number } | null;

const CATEGORY = { es: { Physical: 'Físico', Special: 'Especial', Status: 'Estado' }, en: { Physical: 'Physical', Special: 'Special', Status: 'Status' } };

export function SetEditor({ set, lang, s, onChange, onClose }: { set: PokemonSet; lang: Lang; s: Strings; onChange(set: PokemonSet): void; onClose(): void }) {
  const [picking, setPicking] = useState<Picking>(null);
  const [anyMove, setAnyMove] = useState(false);
  const species = getSpecies(set.species);
  const stats = calcStats(set);
  const required = speciesRequirements(set.species);
  const learn = learnsetOf(set.species);
  const own = speciesAbilities(species);
  const change = (changes: Partial<PokemonSet>) => onChange(normalizeSet({ ...set, ...changes }));
  const abilityLabel = (name: string) => abilityName(lang, name);
  const abilityDesc = pickableAbilities().find((a) => a.name === set.ability)?.shortDesc;
  const itemDesc = pickableItems().find((i) => i.name === set.item)?.shortDesc;

  const setStat = (key: 'evs' | 'ivs', stat: (typeof STAT_KEYS)[number], value: number) => {
    const next = { ...set[key], [stat]: value };
    // The stat being edited only takes what the others leave free of the EV total.
    if (key === 'evs') next[stat] = Math.min(value, MAX_EV_TOTAL - (evTotal(set) - set.evs[stat]));
    change({ [key]: next });
  };

  const setMove = (slot: number, name: string) => {
    const moves = [...set.moves];
    if (name) moves[slot] = name;
    else moves.splice(slot, 1);
    change({ moves });
  };

  if (picking?.kind === 'species') {
    return (
      <SpeciesPicker lang={lang} s={s} onClose={() => setPicking(null)} onPick={(name) => {
        onChange(blankSet(name, set.level));
        setPicking(null);
      }} />
    );
  }

  if (picking?.kind === 'move') {
    const options = pickableMoves()
      .filter((m) => (anyMove || !learn || learn.has(m.id)) && !set.moves.some((n) => toID(n) === m.id))
      .map((m) => ({
        value: m.name,
        label: moveName(lang, m.name),
        search: `${m.name} ${typeName(lang, m.type)}`,
        content: (
          <>
            <span className="grow">
              <b>{moveName(lang, m.name)}</b>
              <small>{m.shortDesc}</small>
            </span>
            <TypeBadge type={m.type} lang={lang} />
            <span className="muted">
              {CATEGORY[lang][m.category]} · {s.power} {m.basePower || '—'} · {s.accuracy} {m.accuracy === true ? '—' : m.accuracy}
            </span>
          </>
        ),
      }));
    return (
      <Modal title={`${s.move} ${picking.slot + 1}`} onClose={() => setPicking(null)} closeLabel={s.back}>
        <label className="check">
          <input type="checkbox" checked={anyMove} onChange={(e) => setAnyMove(e.target.checked)} /> {s.anyMove}
        </label>
        <SearchList options={options} placeholder={s.search} moreLabel={s.more} onPick={(name) => {
          setMove(picking.slot, name);
          setPicking(null);
        }} />
      </Modal>
    );
  }

  if (picking?.kind === 'item') {
    const options = [
      { value: '', label: s.none },
      ...pickableItems().map((i) => ({
        value: i.name,
        label: itemName(lang, i.name),
        search: i.name,
        content: <span className="grow"><b>{itemName(lang, i.name)}</b><small>{i.shortDesc}</small></span>,
      })),
    ];
    return (
      <Modal title={s.item} onClose={() => setPicking(null)} closeLabel={s.back}>
        <SearchList options={options} placeholder={s.search} moreLabel={s.more} onPick={(name) => {
          change({ item: name });
          setPicking(null);
        }} />
      </Modal>
    );
  }

  const genders = genderOptions(species);
  return (
    <Modal title={speciesName(lang, set.species)} onClose={onClose} closeLabel={s.done}>
      <div className="row hero">
        <div className="portrait"><MonSprite species={set.species} shiny={set.shiny} gender={set.gender} /></div>
        <div className="grow">
          <p>{species.types.map((t) => <TypeBadge key={t} type={t} lang={lang} />)}</p>
          <button onClick={() => setPicking({ kind: 'species' })}>{s.species}: {speciesName(lang, set.species)} ▾</button>
          <div className="row">
            <label>{s.nickname}
              {/* Raw update: normalising on each keystroke is unnecessary for free text. */}
              <input value={set.name} maxLength={MAX_NICKNAME} onChange={(e) => onChange({ ...set, name: e.target.value })} />
            </label>
            <label>{s.level}
              <input type="number" min={1} max={100} value={set.level} onChange={(e) => change({ level: Number(e.target.value) })} />
            </label>
          </div>
        </div>
      </div>

      <div className="grid">
        <label>{s.ability}
          <select value={set.ability} disabled={!!required.ability} onChange={(e) => change({ ability: e.target.value })}>
            <optgroup label={speciesName(lang, set.species)}>
              {own.map((a) => <option key={a.name} value={a.name}>{abilityLabel(a.name)}{a.hidden ? ` (${s.hidden})` : ''}</option>)}
            </optgroup>
            <optgroup label={s.all}>
              {pickableAbilities().filter((a) => !own.some((o) => o.name === a.name)).map((a) => <option key={a.id} value={a.name}>{abilityLabel(a.name)}</option>)}
            </optgroup>
          </select>
          <small>{abilityDesc}</small>
        </label>
        <label>{s.item}
          <button disabled={!!required.item} onClick={() => setPicking({ kind: 'item' })}>{set.item ? itemName(lang, set.item) : s.none} ▾</button>
          <small>{itemDesc}</small>
        </label>
        <label>{s.nature}
          <select value={set.nature} onChange={(e) => change({ nature: e.target.value })}>
            {natures().map((n) => (
              <option key={n.id} value={n.name}>
                {natureName(lang, n.name)}{n.plus && n.plus !== n.minus ? ` (+${STAT_LABEL[lang][n.plus]} −${STAT_LABEL[lang][n.minus!]})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>{s.tera}
          <select value={set.teraType} onChange={(e) => change({ teraType: e.target.value })}>
            {TERA_TYPES.map((t) => <option key={t} value={t}>{typeName(lang, t)}</option>)}
          </select>
        </label>
        <label>{s.gender}
          <select value={set.gender} disabled={genders.length === 1} onChange={(e) => change({ gender: e.target.value })}>
            {genders.length > 1 && <option value="">?</option>}
            {genders.map((g) => <option key={g} value={g}>{g === 'M' ? '♂' : g === 'F' ? '♀' : '—'}</option>)}
          </select>
        </label>
        <label>{s.happiness}
          <input type="number" min={0} max={255} value={set.happiness} onChange={(e) => change({ happiness: Number(e.target.value) })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={!!set.shiny} onChange={(e) => change({ shiny: e.target.checked })} /> {s.shiny} ✨
        </label>
      </div>

      <h3>{s.moves}</h3>
      <div className="moves">
        {[0, 1, 2, 3].map((slot) => {
          const name = set.moves[slot];
          const move = name ? pickableMoves().find((m) => m.name === name) : undefined;
          return (
            <div className="move-slot" key={slot}>
              <button className="grow" disabled={slot > set.moves.length} onClick={() => setPicking({ kind: 'move', slot })}>
                {name ? moveName(lang, name) : `+ ${s.move}`} {move && <TypeBadge type={move.type} lang={lang} />}
              </button>
              {name && name !== required.move && <button aria-label={s.remove} onClick={() => setMove(slot, '')}>×</button>}
            </div>
          );
        })}
      </div>
      <button onClick={() => change({ moves: suggestMoves(set.species, Math.random) })}>🎲 {s.suggest}</button>

      <h3>{s.stats}</h3>
      <table className="stats">
        <thead>
          <tr><th></th><th>{s.base}</th><th colSpan={2}>{s.ev} ({evTotal(set)}/{MAX_EV_TOTAL})</th><th>{s.iv}</th><th>{s.total}</th></tr>
        </thead>
        <tbody>
          {STAT_KEYS.map((k) => (
            <tr key={k}>
              <th>{STAT_LABEL[lang][k]}</th>
              <td>{species.baseStats[k]}</td>
              <td className="slider"><input type="range" min={0} max={MAX_EV} step={4} value={set.evs[k]} aria-label={`EV ${STAT_LABEL[lang][k]}`} onChange={(e) => setStat('evs', k, Number(e.target.value))} /></td>
              <td><input type="number" min={0} max={MAX_EV} value={set.evs[k]} onChange={(e) => setStat('evs', k, Number(e.target.value))} /></td>
              <td><input type="number" min={0} max={MAX_IV} value={set.ivs[k]} onChange={(e) => setStat('ivs', k, Number(e.target.value))} /></td>
              <td><b>{stats[k]}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
