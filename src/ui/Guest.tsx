// What opens from an invitation link: a phone used as a controller, or the rival on another computer.
import { useEffect, useRef, useState } from 'react';
import type { SideId } from '../engine/protocol';
import { mirrored } from '../net/match';
import { joinRoom } from '../net/room';
import type { Client, ClientStatus, Role } from '../net/room';
import type { Via } from '../net/transport';
import { Battle } from './Battle';
import { loadConfig, saveConfig } from './config';
import type { Config } from './config';
import { Controller } from './Controller';
import { STRINGS } from './i18n';
import { TeamPanel } from './TeamPanel';

export function Guest({ code, side, role, via }: { code: string; side: SideId; role: Role; via: Via }) {
  const [own, setOwn] = useState<Config>(loadConfig);
  const [joining, setJoining] = useState(role === 'controller');
  const [status, setStatus] = useState<ClientStatus>('connecting');
  const [game, setGame] = useState<{ config: Config; round: number } | null>(null);
  const client = useRef<Client | null>(null);
  const s = STRINGS[own.lang];

  useEffect(() => saveConfig(own), [own]);
  useEffect(() => {
    if (!joining) return;
    client.current = joinRoom(via, code, side, role, role === 'guest' ? own.player : undefined,
      (config) => setGame((g) => ({ config, round: (g?.round ?? 0) + 1 })), setStatus);
    return () => client.current?.close();
    // Joining happens once, with the team as it was.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joining]);

  const seat = () => (side === 'p2' ? mirrored(client.current!.seat) : client.current!.seat);
  const problem = status === 'full' ? s.roomFull : status === 'lost' ? s.lost : '';

  return (
    <main>
      {!game && <header className="top"><h1>Poké Arena · {code}</h1></header>}
      {problem && <p className="error">{problem}</p>}
      {!joining && (
        <>
          <TeamPanel backView title={s.you} namePlaceholder={s.yourName} side={own.player} random={own.random} lang={own.lang} s={s}
            onChange={(player) => setOwn({ ...own, player })} />
          <button className="primary" disabled={!own.player.team.length} onClick={() => setJoining(true)}>{s.join}</button>
        </>
      )}
      {joining && !game && <p className="muted">{status === 'joined' ? s.waitingHost : s.connecting}</p>}
      {game && role === 'controller' && <Controller key={game.round} config={game.config} s={STRINGS[game.config.lang]} seat={seat()} />}
      {game && role === 'guest' && (
        <Battle key={game.round} config={{ ...game.config, sound: own.sound, lang: game.config.lang }} s={STRINGS[game.config.lang]}
          screen={seat()} players={[seat()]} onExit={() => { location.href = location.pathname; }}
          onSound={(sound) => setOwn((c) => ({ ...c, sound }))} />
      )}
    </main>
  );
}
