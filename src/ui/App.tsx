import { useEffect, useRef, useState } from 'react';
import type { SideId } from '../engine/protocol';
import { Match, withNames } from '../net/match';
import { Room } from '../net/room';
import type { Role } from '../net/room';
import type { Via } from '../net/transport';
import { Battle } from './Battle';
import { loadConfig, saveConfig } from './config';
import type { Config, Mode, SideConfig } from './config';
import { Guest } from './Guest';
import { STRINGS } from './i18n';
import { Lobby } from './Lobby';
import { Setup } from './Setup';
import { track } from './track';

/** Which sides other devices take in each mode. */
const REMOTE: Record<Mode, Partial<Record<SideId, Role>>> = {
  cpu: {}, hotseat: {}, phone: { p1: 'controller' }, phones: { p1: 'controller', p2: 'controller' }, online: { p2: 'guest' },
};
const LOCAL: Record<Mode, SideId[]> = { cpu: ['p1'], hotseat: ['p1', 'p2'], phone: [], phones: [], online: ['p1'] };

type Joined = Partial<Record<SideId, SideConfig | true>>;

function Host() {
  const [config, setConfig] = useState<Config>(loadConfig);
  // The setup frozen for the battle in progress; `round` restarts it on a rematch.
  const [fight, setFight] = useState<{ config: Config; match: Match; round: number } | null>(null);
  const [lobby, setLobby] = useState<{ config: Config; code: string; via: Via | null; error: boolean; joined: Joined } | null>(null);
  const room = useRef<Room | null>(null);
  const match = useRef<Match | null>(null);
  const s = STRINGS[config.lang];

  useEffect(() => {
    saveConfig(config);
    document.documentElement.lang = config.lang;
  }, [config]);

  const start = (setup: Config, round = 0) => {
    const named = withNames(setup);
    match.current?.destroy();
    match.current = new Match(named, !['cpu', 'phone'].includes(named.mode));
    room.current?.play(match.current, named);
    scrollTo(0, 0);
    track('match_started', { mode: named.mode, game_type: named.gameType, random: named.random });
    setLobby(null);
    setFight({ config: named, match: match.current, round });
  };

  const leave = () => {
    match.current?.destroy();
    room.current?.close();
    match.current = room.current = null;
    setFight(null);
    setLobby(null);
  };

  const onFight = (setup: Config) => {
    const expected = Object.keys(REMOTE[setup.mode]);
    if (!expected.length) return start(setup);
    room.current = new Room(
      REMOTE[setup.mode],
      (joined) => setLobby((l) => l && { ...l, joined }),
      (via) => setLobby((l) => l && { ...l, via }),
      () => setLobby((l) => l && { ...l, error: true }),
    );
    setLobby({ config: setup, code: room.current.code, via: null, error: false, joined: {} });
  };

  // The battle begins as soon as everyone is in.
  useEffect(() => {
    if (!lobby || !Object.keys(REMOTE[lobby.config.mode]).every((side) => lobby.joined[side as SideId])) return;
    const guest = lobby.joined.p2;
    start(lobby.config.mode === 'online' && typeof guest === 'object' ? { ...lobby.config, rival: guest } : lobby.config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby]);

  return (
    <main>
      <header className="top">
        <h1>Poké Arena</h1>
        {!fight && (
          <button onClick={() => setConfig({ ...config, lang: config.lang === 'es' ? 'en' : 'es' })}>
            {config.lang === 'es' ? 'English' : 'Español'}
          </button>
        )}
      </header>
      {fight ? (
        <Battle key={fight.round} config={{ ...fight.config, sound: config.sound }} s={s}
          screen={fight.match.seat('p1')} players={LOCAL[fight.config.mode].map((side) => fight.match.seat(side))}
          onExit={leave} onRematch={() => start(fight.config, fight.round + 1)}
          onSound={(sound) => setConfig((c) => ({ ...c, sound }))} />
      ) : lobby ? (
        <Lobby code={lobby.code} via={lobby.via} expected={REMOTE[lobby.config.mode]} joined={lobby.joined} error={lobby.error} s={s} onCancel={leave} />
      ) : (
        <Setup config={config} s={s} onChange={setConfig} onFight={onFight} />
      )}
      <footer>
        {s.credit}
        <br />
        <a href="https://ko-fi.com/marabunta" target="_blank" rel="noopener noreferrer"
          onClick={() => track('kofi_click', { project: 'poke-arena', link_url: 'https://ko-fi.com/marabunta' })}>☕ {s.kofi}</a>
        {' · '}<a href="https://marabunta-labs.vercel.app">Marabunta Labs</a>
        {' · '}<a href="/privacy.html">{s.privacy}</a>
      </footer>
    </main>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const code = params.get('room');
  if (!code) return <Host />;
  return <Guest code={code} side={params.get('side') === 'p1' ? 'p1' : 'p2'} role={params.get('role') === 'guest' ? 'guest' : 'controller'} via={params.get('via') === 'p2p' ? 'p2p' : 'relay'} />;
}
