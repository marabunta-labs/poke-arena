// The phone as a game pad: only the menus of one side.
import { useEffect, useState } from 'react';
import { parseCondition, parseDetails } from '../engine/protocol';
import { speciesName } from '../i18n/names';
import type { Prompt, Seat } from '../net/match';
import { Commands, HpBar, StatusTag } from './BattleMenus';
import { applyLine, emptyView } from './battleView';
import type { Config } from './config';
import type { Strings } from './i18n';
import { MonIcon, trainerUrl } from './shared';
import './battle.css';

/** `seat` shows this player as p1 (mirrored when needed) and so does `config`. */
export function Controller({ config, s, seat }: { config: Config; s: Strings; seat: Seat }) {
  const { lang } = config;
  const [view, setView] = useState(emptyView);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);

  useEffect(
    () =>
      seat.subscribe({
        onLines: (lines) => setView((v) => lines.reduce((acc, line) => applyLine(acc, line, lang, config.rival.name, config.player.name), v)),
        onPrompt: (p) => {
          setPrompt(p);
          if (p) {
            setTurn((t) => t + 1);
            navigator.vibrate?.(60);
          }
        },
        onError: (m) => setError(m === 'item' ? s.noEffect : m),
      }),
    // The seat lives as long as this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const actives = prompt?.request.side.pokemon.filter((m) => m.active) ?? [];
  return (
    <div className="pad">
      <header className="row">
        <img src={trainerUrl(config.player.trainer)} alt="" />
        <b>{config.player.name}</b>
      </header>
      <div className="console">
        {view.winner !== null ? (
          <div className="dialog"><p className="message">{view.winner === '' ? s.tie : view.winner === config.player.name ? s.win : s.lose}</p></div>
        ) : (
          <>
            {actives.map((m) => {
              const c = parseCondition(m.condition);
              const species = parseDetails(m.details).species;
              return (
                <div key={m.ident} className="pad-mon">
                  <MonIcon species={species} />
                  <span className="grow">{speciesName(lang, species)} <StatusTag status={c.status} lang={lang} /><HpBar hp={c.hp} maxHp={c.maxHp} /></span>
                </div>
              );
            })}
            <div className="dialog">
              {prompt ? (
                <Commands key={turn} prompt={prompt} foes={[view.active.p2a, view.active.p2b]} lang={lang} s={s}
                  onChoose={(choice) => { setError(''); seat.choose(choice); }} onForfeit={() => seat.forfeit()} />
              ) : (
                <p className="message">{s.waitTurn}</p>
              )}
            </div>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <p className="muted">{view.log.filter((l) => !l.startsWith('—')).slice(-3).join(' ')}</p>
    </div>
  );
}
