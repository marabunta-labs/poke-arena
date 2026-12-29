import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { parseLine } from '../engine/protocol';
import type { SideId } from '../engine/protocol';
import type { Prompt, Seat } from '../net/match';
import { animateAfter, animateBefore } from './anim';
import type { Stage } from './anim';
import { Commands, HpBar, StatusTag } from './BattleMenus';
import { STAT_LABEL, TERRAIN_NAME, WEATHER_NAME, applyLine, emptyView } from './battleView';
import type { ActiveMon, Key, View } from './battleView';
import type { Config } from './config';
import type { Strings } from './i18n';
import { MonSprite, backgroundStyle, trainerUrl } from './shared';
import { playMusic, playSfx, setEffects } from './sound';
import { track } from './track';
import type { SoundSettings } from './sound';
import type { Lang } from '../i18n/names';
import './battle.css';

/** How long a message stays before the next event. */
const READ_MS = 650;
const KEYS: Key[] = ['p2b', 'p2a', 'p1a', 'p1b'];

function HpBox({ mon, side, lang, size, fainted }: { mon: ActiveMon; side: SideId; lang: Lang; size?: number; fainted: number }) {
  return (
    <div className={`hpbox ${side}`}>
      <div className="hpbox-name">
        <b>{mon.name} {mon.gender === 'M' ? <span className="male">♂</span> : mon.gender === 'F' ? <span className="female">♀</span> : null}</b>
        <span>Nv.{mon.level}</span>
      </div>
      <HpBar hp={mon.hp} maxHp={mon.maxHp} />
      <div className="hpbox-foot">
        {size !== undefined && (
          <span className="balls" aria-label={`${size - fainted}/${size}`}>
            {Array.from({ length: size }, (_, i) => <i key={i} className={i < size - fainted ? '' : 'out'} />)}
          </span>
        )}
        <span><StatusTag status={mon.status} lang={lang} />{mon.tera && <span className="status">Tera</span>}</span>
        {side === 'p1' && <b>{mon.hp}/{mon.maxHp}</b>}
      </div>
      <div className="boosts">
        {Object.entries(mon.boosts).filter(([, v]) => v !== 0).map(([k, v]) => <span key={k} className={v > 0 ? 'up' : 'down'}>{STAT_LABEL[lang][k] ?? k} {v > 0 ? `+${v}` : v}</span>)}
      </div>
    </div>
  );
}

/** The player's character seen from behind: a vertical strip of throwing frames. */
function BackTrainer({ id, frame }: { id: string; frame: number }) {
  const [strip, setStrip] = useState<{ frames: number; stride: number; size: number } | null>(null);
  return (
    <div className="back-trainer">
      <img src={`/backs/${id}.png`} alt="" hidden={!strip}
        onLoad={(e) => {
          const { naturalWidth: size, naturalHeight: h } = e.currentTarget;
          // Gen 4 strips have a one pixel line between frames.
          const stride = h % size === 0 ? size : size + 1;
          setStrip({ size, stride, frames: Math.round((h + stride - size) / stride) });
        }}
        style={strip ? { transform: `translateY(${(-Math.min(frame, strip.frames - 1) * strip.stride * 100) / ((strip.frames - 1) * strip.stride + strip.size)}%)` } : undefined}
      />
    </div>
  );
}

interface Props {
  /** Names already filled in (see `withNames`); `player` is who is drawn from behind. */
  config: Config;
  s: Strings;
  /** Whose view of the battle is on screen. */
  screen: Seat;
  /** The sides that play with this screen: none (phones), one, or both (same computer). */
  players: Seat[];
  onExit(): void;
  onRematch?(): void;
  onSound(sound: SoundSettings): void;
}

export function Battle({ config, s, screen, players, onExit, onRematch, onSound }: Props) {
  const { lang } = config;
  const playerName = config.player.name;
  const rivalName = config.rival.name;
  const [sound, setSound] = useState(config.sound);
  setEffects(sound.effects);

  const fieldRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const monRefs = useRef<Partial<Record<Key, HTMLDivElement | null>>>({});
  const queue = useRef<string[]>([]);
  const viewRef = useRef<View>(emptyView());
  const running = useRef(false);
  const fast = useRef(false);
  const advance = useRef<() => void>(() => {});
  const [view, setView] = useState<View>(viewRef.current);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState(s.challenge.replace('{0}', rivalName));
  const [prompts, setPrompts] = useState<Partial<Record<SideId, Prompt | null>>>({});
  const [error, setError] = useState('');
  const [frame, setFrame] = useState(0);
  const [intro, setIntro] = useState(true);
  /** Who last said "it's me" when two people share the screen. */
  const [ready, setReady] = useState<SideId | null>(null);

  useEffect(() => {
    let alive = true;
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, fast.current ? 0 : ms);
        advance.current = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    const stage: Stage = {
      field: fieldRef.current!,
      mon: (key) => monRefs.current[key] ?? null,
      fast: () => fast.current || !alive,
      async throwBall(side) {
        if (side !== 'p1' || stage.fast()) return;
        for (let f = 1; f <= 4; f++) {
          setFrame(f);
          await new Promise((r) => setTimeout(r, 110));
        }
        setTimeout(() => setFrame(0), 350);
      },
    };

    // Replays the protocol one line at a time: animation, new state, message, pause.
    const play = async () => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      while (alive && queue.current.length) {
        const line = queue.current.shift()!;
        const msg = parseLine(line);
        if (!msg) continue;
        if (msg.cmd === 'switch') setIntro(false);
        await animateBefore(stage, msg);
        if (!alive) return;
        const before = viewRef.current;
        const next = applyLine(before, line, lang, rivalName, playerName);
        if (next === before) {
          await animateAfter(stage, msg);
          continue;
        }
        viewRef.current = next;
        const text = next.log.slice(before.log.length).filter((t) => !t.startsWith('—'));
        // Committed at once so the animation finds the new Pokémon on screen.
        flushSync(() => {
          setView(next);
          if (text.length) setMessage(text.join(' '));
        });
        await animateAfter(stage, msg);
        if (text.length && alive) await sleep(READ_MS);
      }
      running.current = false;
      fast.current = false;
      if (alive) setBusy(false);
    };

    const unsubscribe = [
      screen.subscribe({
        onLines: (lines, replay) => {
          queue.current.push(...lines);
          if (replay) fast.current = true;
          setBusy(true);
          // The first lines wait for the trainers to walk in.
          setTimeout(() => void play(), viewRef.current.turn || replay ? 0 : 900);
        },
      }),
      ...players.map((seat) =>
        seat.subscribe({
          onPrompt: (prompt) => {
            setPrompts((p) => ({ ...p, [seat.side]: prompt }));
          },
          onError: (m) => setError(m === 'item' ? s.noEffect : m),
        }),
      ),
    ];
    return () => {
      alive = false;
      queue.current = [];
      running.current = false;
      unsubscribe.forEach((stop) => stop());
    };
    // The seats do not change while the battle screen is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const over = view.winner !== null && !busy;
  const chooser = players.find((p) => prompts[p.side]);
  const prompt = chooser ? prompts[chooser.side]! : null;
  const commanding = !busy && !over && !!prompt;
  const passing = commanding && players.length > 1 && ready !== chooser!.side;
  const chooserName = chooser?.side === 'p2' ? rivalName : playerName;
  const doubles = config.gameType === 'doubles';

  // The theme plays until the battle is decided.
  const ended = view.winner !== null;
  useEffect(() => (sound.music && !ended ? playMusic(sound.track) : undefined), [sound.music, sound.track, ended]);
  useEffect(() => {
    if (!over) return;
    playSfx(view.winner === playerName || players.length !== 1 ? 'win' : 'lose');
    track('match_finished', { mode: config.mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  const toggle = (key: 'music' | 'effects') => {
    const next = { ...sound, [key]: !sound[key] };
    setSound(next);
    onSound(next);
  };

  // Keyboard like a console: arrows move, Z/Enter confirms, X/Escape goes back.
  useEffect(() => {
    const buttons = () => [...screenRef.current!.querySelectorAll<HTMLButtonElement>('[data-nav] button:not(:disabled)')];
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (busy) {
        if (['z', 'enter', ' '].includes(key)) {
          e.preventDefault();
          advance.current();
        }
        return;
      }
      const list = buttons();
      const at = list.indexOf(document.activeElement as HTMLButtonElement);
      const step = ({ arrowleft: -1, arrowright: 1, arrowup: -2, arrowdown: 2 } as Record<string, number>)[key];
      if (step && list.length) {
        e.preventDefault();
        list[at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + step))].focus();
      } else if (key === 'z' && at >= 0) list[at].click();
      else if (['x', 'escape', 'backspace'].includes(key)) screenRef.current!.querySelector<HTMLButtonElement>('[data-back]')?.click();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [busy]);

  const result = () => {
    if (view.winner === '') return s.tie;
    if (players.length === 1) return view.winner === playerName ? s.win : s.lose;
    return s.winner.replace('{0}', view.winner!);
  };

  return (
    <div className="battle">
      <div className="battle-bar">
        <button onClick={onExit}>← {s.back}</button>
        <span className="row">
          <button aria-pressed={sound.music} onClick={() => toggle('music')}>{sound.music ? '🎵' : '🔇'} {s.music}</button>
          <button aria-pressed={sound.effects} onClick={() => toggle('effects')}>{sound.effects ? '🔊' : '🔇'} {s.effects}</button>
        </span>
        {busy && <button onClick={() => { fast.current = true; advance.current(); }}>⏭ {s.skip}</button>}
      </div>
      <div className="console" ref={screenRef} onClickCapture={(e) => (e.target as HTMLElement).closest('button') && playSfx('select')}>
        <div className={doubles ? 'field doubles' : 'field'} ref={fieldRef}>
          <div className="backdrop" style={backgroundStyle(config.scenario)} />
          <div className={`sky ${view.weather} ${view.terrain}`} />
          <div className="conditions">
            {view.weather && <span>{WEATHER_NAME[lang][view.weather]}</span>}
            {view.terrain && <span>{TERRAIN_NAME[lang][view.terrain]}</span>}
          </div>
          <img className={`foe-trainer${intro ? ' intro' : ''}`} src={trainerUrl(config.rival.trainer)} alt={rivalName} />
          {KEYS.map((key) => {
            const mon = view.active[key];
            return mon && !mon.fainted && (
              <div key={key} className={`mon-pos ${key.slice(0, 2)} ${key}`}>
                <div className="mon-body" ref={(el) => { monRefs.current[key] = el; return () => { monRefs.current[key] = null; }; }}>
                  <MonSprite species={mon.species} shiny={mon.shiny} gender={mon.gender} back={key.startsWith('p1')} />
                </div>
              </div>
            );
          })}
          {(['p1', 'p2'] as const).map((side) => {
            const team = side === 'p1' ? config.player.team : config.rival.team;
            const here = ([`${side}a`, `${side}b`] as Key[]).flatMap((k) => view.active[k] ?? []);
            return (
              <div key={side} className={`hp-stack ${side}`}>
                {here.map((mon, i) => <HpBox key={i} mon={mon} side={side} lang={lang} size={i ? undefined : team.length} fainted={view.fainted[side]} />)}
              </div>
            );
          })}
          <BackTrainer id={config.player.trainer} frame={frame} />
          <div className="wipe" />
        </div>

        <div className="dialog" onClick={() => busy && advance.current()}>
          {over ? (
            <div className="main-menu" data-nav>
              <p className="message">{result()}</p>
              <div className="box command-grid">
                {onRematch && <button className="cmd" autoFocus onClick={onRematch}>{s.rematch}</button>}
                <button className="cmd" onClick={onExit}>{s.back}</button>
              </div>
            </div>
          ) : passing ? (
            <div className="main-menu" data-nav>
              <p className="message">{s.turnOf.replace('{0}', chooserName)}</p>
              <div className="box command-grid">
                <button className="cmd" autoFocus onClick={() => setReady(chooser!.side)}>{s.ready}</button>
              </div>
            </div>
          ) : commanding ? (
            <Commands key={`${chooser!.side}-${prompt.request.rqid}-${view.log.length}`} prompt={prompt} lang={lang} s={s}
              foes={chooser!.side === 'p1' ? [view.active.p2a, view.active.p2b] : [view.active.p1a, view.active.p1b]}
              onChoose={(choice) => { setError(''); setReady(null); chooser!.choose(choice); }}
              onForfeit={() => chooser!.forfeit()} />
          ) : (
            <p className="message" aria-live="polite">
              <span key={message} className="typed">{busy || players.length ? message : s.onPhones}</span>
              {busy && <span className="more">▼</span>}
            </p>
          )}
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {players.length > 0 && <p className="muted">{s.keys}</p>}
      <details className="panel">
        <summary>{s.log}</summary>
        <div className="log">{view.log.map((line, i) => <p key={i} className={line.startsWith('—') ? 'turn' : ''}>{line}</p>)}</div>
      </details>
    </div>
  );
}
