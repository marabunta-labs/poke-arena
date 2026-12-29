import { randomScenario, randomTeam, randomTrainerId } from '../engine/random';
import type { RandomStyle } from '../engine/random';
import { SCENARIOS, TERRAINS, WEATHERS, getScenario } from '../data/scenarios';
import type { Terrain, Weather } from '../data/scenarios';
import type { AiLevel } from '../engine/ai';
import { TERRAIN_NAME, WEATHER_NAME } from './battleView';
import { MODES } from './config';
import type { Config, Mode } from './config';
import type { GameType } from '../engine/battle';
import type { Strings } from './i18n';
import { backgroundStyle } from './shared';
import { TeamPanel } from './TeamPanel';
import { LevelButton, withLevel } from './LevelButton';
import { TRACKS } from './sound';
import { DEFAULT_LEVEL } from '../engine/teams';

export function Setup({ config, s, onChange, onFight }: { config: Config; s: Strings; onChange(config: Config): void; onFight(config: Config): void }) {
  const { lang, random } = config;
  const update = (changes: Partial<Config>) => onChange({ ...config, ...changes });
  const setRandom = (changes: Partial<Config['random']>) => update({ random: { ...random, ...changes } });
  const twoPeople = !['cpu', 'phone'].includes(config.mode);
  const ready = config.player.team.length > 0 && (config.mode === 'online' || config.rival.team.length > 0);

  // New teams, rival and arena; the player's own trainer and name stay.
  const quickBattle = () => {
    const rivalTrainer = randomTrainerId(Math.random, config.player.trainer);
    const next: Config = {
      ...config,
      ...randomScenario(true),
      player: { ...config.player, team: randomTeam(random) },
      rival: { name: '', trainer: rivalTrainer, team: randomTeam(random) },
    };
    onChange(next);
    onFight(next);
  };

  return (
    <>
      <div className="actions">
        <button className="primary" disabled={!ready} onClick={() => onFight(config)}>{s.fight}</button>
        <button onClick={quickBattle}>{s.quick}</button>
        <LevelButton label={s.sameLevel} apply={s.apply} initial={DEFAULT_LEVEL} onApply={(level) => update({
          player: { ...config.player, team: withLevel(config.player.team, level) },
          rival: { ...config.rival, team: withLevel(config.rival.team, level) },
        })} />
        {!ready && <span className="error">{s.emptyTeam}</span>}
      </div>

      <section className="panel">
        <div className="row wrap">
          <label>{s.mode}
            <select value={config.mode} onChange={(e) => update({ mode: e.target.value as Mode })}>
              {MODES.map((m) => <option key={m} value={m}>{s[`mode_${m}`]}</option>)}
            </select>
          </label>
          <label>{s.gameType}
            <select value={config.gameType} onChange={(e) => update({ gameType: e.target.value as GameType })}>
              <option value="singles">{s.singles}</option>
              <option value="doubles">{s.doubles}</option>
            </select>
          </label>
        </div>
      </section>

      <div className="sides">
        <TeamPanel backView title={s.you} namePlaceholder={s.yourName} side={config.player} random={random} lang={lang} s={s} onChange={(player) => update({ player })} />
        {config.mode === 'online' ? (
          <section className="panel"><h2>{s.rival}</h2><p className="muted">{s.guestTeam}</p></section>
        ) : (
          <TeamPanel title={twoPeople ? s.player2 : s.rival} namePlaceholder={s.rivalName} side={config.rival} random={random} lang={lang} s={s} onChange={(rival) => update({ rival })} />
        )}
      </div>

      <section className="panel">
        <h2>{s.arena}</h2>
        <div className="scenarios">
          {SCENARIOS.map((sc) => (
            <button key={sc.id} className={sc.id === config.scenario ? 'selected' : ''} onClick={() => update({ scenario: sc.id })}>
              <span className="thumb" style={backgroundStyle(sc.id)} />
              {getScenario(sc.id)[lang]}
            </button>
          ))}
        </div>
        <div className="row wrap">
          <label>{s.weather}
            <select value={config.weather} onChange={(e) => update({ weather: e.target.value as Weather })}>
              {WEATHERS.map((w) => <option key={w} value={w}>{w ? WEATHER_NAME[lang][w] : s.none}</option>)}
            </select>
          </label>
          <label>{s.terrain}
            <select value={config.terrain} onChange={(e) => update({ terrain: e.target.value as Terrain })}>
              {TERRAINS.map((t) => <option key={t} value={t}>{t ? TERRAIN_NAME[lang][t] : s.none}</option>)}
            </select>
          </label>
          <label>{s.music}
            <select value={config.sound.track} onChange={(e) => update({ sound: { ...config.sound, track: e.target.value } })}>
              <option value="">{s.randomTrack}</option>
              {TRACKS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label hidden={twoPeople}>{s.difficulty}
            <select value={config.ai} onChange={(e) => update({ ai: e.target.value as AiLevel })}>
              {(['easy', 'normal', 'hard'] as const).map((a) => <option key={a} value={a}>{s[a]}</option>)}
            </select>
          </label>
        </div>
      </section>

      <details className="panel">
        <summary>{s.randomOpts}</summary>
        <div className="row wrap">
          <label>{s.style}
            <select value={random.style} onChange={(e) => setRandom({ style: e.target.value as RandomStyle })}>
              <option value="competitive">{s.competitive}</option>
              <option value="chaos">{s.chaos}</option>
            </select>
          </label>
          <label>{s.size}
            <select value={random.size} onChange={(e) => setRandom({ size: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <label>{s.level}
            <input type="number" min={1} max={100} placeholder={s.auto} value={random.level ?? ''}
              onChange={(e) => setRandom({ level: e.target.value ? Math.min(100, Math.max(1, Number(e.target.value))) : null })} />
          </label>
        </div>
        {random.style === 'chaos' && (
          <div className="row wrap">
            <span>{s.gens} {random.gens.length === 0 && `(${s.allGens})`}</span>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
              <label key={g} className="check">
                <input type="checkbox" checked={random.gens.includes(g)}
                  onChange={(e) => setRandom({ gens: e.target.checked ? [...random.gens, g] : random.gens.filter((x) => x !== g) })} />
                {g}
              </label>
            ))}
            <label className="check"><input type="checkbox" checked={random.legendaries} onChange={(e) => setRandom({ legendaries: e.target.checked })} /> {s.legendaries}</label>
            <label className="check"><input type="checkbox" checked={random.fullyEvolved} onChange={(e) => setRandom({ fullyEvolved: e.target.checked })} /> {s.evolved}</label>
          </div>
        )}
      </details>
    </>
  );
}
