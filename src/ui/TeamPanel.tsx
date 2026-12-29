import { useState } from 'react';
import { randomMon, randomTeam } from '../engine/random';
import type { RandomTeamOptions } from '../engine/random';
import { MAX_TEAM, averageLevel, blankSet, teamToText, textToTeam } from '../engine/teams';
import { BACK_TRAINERS, TRAINERS, trainerName } from '../data/trainers';
import { fold, itemName, moveName, speciesName } from '../i18n/names';
import type { Lang } from '../i18n/names';
import type { SideConfig } from './config';
import type { Strings } from './i18n';
import { LevelButton, withLevel } from './LevelButton';
import { Modal, MonIcon, trainerUrl } from './shared';
import { SetEditor } from './SetEditor';
import { SpeciesPicker } from './SpeciesPicker';

const KINDS = {
  es: { hero: 'Protagonistas y rivales', leader: 'Líderes y campeones', villain: 'Villanos', other: 'Más personajes', class: 'Clases' },
  en: { hero: 'Heroes and rivals', leader: 'Leaders and champions', villain: 'Villains', other: 'More characters', class: 'Classes' },
};

interface Props {
  title: string;
  /** Only offer characters that can be seen from behind (the player). */
  backView?: boolean;
  namePlaceholder: string;
  side: SideConfig;
  random: RandomTeamOptions;
  lang: Lang;
  s: Strings;
  onChange(side: SideConfig): void;
}

export function TeamPanel({ title, backView, namePlaceholder, side, random, lang, s, onChange }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const { team } = side;
  const [filter, setFilter] = useState('');
  const shown = TRAINERS.filter((t) => (!backView || BACK_TRAINERS.includes(t.id)) && fold(`${trainerName(t.id, lang)} ${t.name}`).includes(fold(filter.trim())));
  const setTeam = (next: SideConfig['team']) => onChange({ ...side, team: next });
  const replace = (i: number, set: SideConfig['team'][number]) => setTeam(team.map((m, j) => (j === i ? set : m)));

  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="row">
        <button className="portrait trainer" onClick={() => setPicking(true)} title={s.trainer}>
          <img src={trainerUrl(side.trainer)} alt={trainerName(side.trainer, lang)} />
        </button>
        <label className="grow">{namePlaceholder}
          <input value={side.name} maxLength={18} placeholder={trainerName(side.trainer, lang)} onChange={(e) => onChange({ ...side, name: e.target.value })} />
        </label>
      </div>

      <ol className="team">
        {team.map((mon, i) => (
          <li key={i}>
            <button className="grow mon" onClick={() => setEditing(i)}>
              <MonIcon species={mon.species} />
              <span className="grow">
                <b>{mon.name || speciesName(lang, mon.species)}{mon.shiny ? ' ✨' : ''}</b> <span className="muted">Nv. {mon.level}{mon.item ? ` · ${itemName(lang, mon.item)}` : ''}</span>
                <small>{mon.moves.map((m) => moveName(lang, m)).join(' · ')}</small>
              </span>
            </button>
            <button title={s.reroll} aria-label={s.reroll} onClick={() => replace(i, randomMon(random))}>🎲</button>
            <button title={s.remove} aria-label={s.remove} onClick={() => setTeam(team.filter((_, j) => j !== i))}>×</button>
          </li>
        ))}
      </ol>

      <div className="row wrap">
        <button disabled={team.length >= MAX_TEAM} onClick={() => setAdding(true)}>+ {s.add}</button>
        <button onClick={() => setTeam(randomTeam(random))}>🎲 {s.random}</button>
        <button onClick={() => { setText(teamToText(team)); setError(false); }}>{s.importExport}</button>
      </div>
      <div className="row wrap">
        <LevelButton label={s.setAll} apply={s.apply} initial={averageLevel(team)} disabled={!team.length} onApply={(level) => setTeam(withLevel(team, level))} />
      </div>

      {adding && (
        <SpeciesPicker lang={lang} s={s} onClose={() => setAdding(false)} onPick={(name) => {
          setTeam([...team, blankSet(name, averageLevel(team))]);
          setEditing(team.length);
          setAdding(false);
        }} />
      )}
      {editing !== null && team[editing] && (
        <SetEditor set={team[editing]} lang={lang} s={s} onChange={(set) => replace(editing, set)} onClose={() => setEditing(null)} />
      )}
      {picking && (
        <Modal title={s.trainer} onClose={() => setPicking(false)} closeLabel={s.close}>
          <input className="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={s.search} />
          {(['hero', 'leader', 'villain', 'other', 'class'] as const).filter((kind) => shown.some((t) => t.kind === kind)).map((kind) => (
            <div key={kind}>
              <h3>{KINDS[lang][kind]}</h3>
              <div className="trainers">
                {shown.filter((t) => t.kind === kind).map((t) => (
                  <button key={t.id} className={t.id === side.trainer ? 'selected' : ''} onClick={() => { onChange({ ...side, trainer: t.id }); setPicking(false); setFilter(''); }}>
                    <img src={trainerUrl(t.id)} alt="" loading="lazy" />
                    {trainerName(t.id, lang)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Modal>
      )}
      {text !== null && (
        <Modal title={s.importExport} onClose={() => setText(null)} closeLabel={s.close}>
          <textarea rows={18} value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="error">{s.badText}</p>}
          <div className="row">
            <button onClick={() => {
              const next = textToTeam(text);
              if (!next) return setError(true);
              setTeam(next);
              setText(null);
            }}>{s.import}</button>
            <button onClick={() => void navigator.clipboard.writeText(text)}>{s.copy}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
