import { toDataURL } from 'qrcode';
import { useEffect, useState } from 'react';
import type { Role } from '../net/room';
import type { Via } from '../net/transport';
import type { SideId } from '../engine/protocol';
import type { Strings } from './i18n';

/** The address other devices have to open (`localhost` means nothing to a phone). */
export function joinUrl(code: string, side: SideId, role: Role, via: Via): string {
  const url = new URL(location.href);
  if (['localhost', '127.0.0.1'].includes(url.hostname) && __LAN_IP__) url.hostname = __LAN_IP__;
  url.search = new URLSearchParams({ room: code, side, role, via }).toString();
  return url.href;
}

function Invite({ url, label, joined, s }: { url: string; label: string; joined: boolean; s: Strings }) {
  const [qr, setQr] = useState('');
  useEffect(() => void toDataURL(url, { margin: 1, width: 220 }).then(setQr), [url]);
  return (
    <div className="panel invite">
      <h3>{label}</h3>
      {joined ? <p className="joined">✔ {s.joined}</p> : qr && <img src={qr} alt="QR" />}
      <a href={url} target="_blank" rel="noreferrer">{url}</a>
      {!joined && <button onClick={() => void navigator.clipboard?.writeText(url)}>{s.copy}</button>}
    </div>
  );
}

interface Props {
  code: string;
  /** Null while the room is being opened. */
  via: Via | null;
  expected: Partial<Record<SideId, Role>>;
  joined: Partial<Record<SideId, unknown>>;
  error: boolean;
  s: Strings;
  onCancel(): void;
}

export function Lobby({ code, via, expected, joined, error, s, onCancel }: Props) {
  return (
    <>
      <div className="actions">
        <button onClick={onCancel}>← {s.back}</button>
        <b>{s.room}: {code}</b>
        <span className="muted">{s.waitingPlayers}</span>
      </div>
      {error && <p className="error">{s.noRelay}</p>}
      <div className="sides">
        {via && (Object.entries(expected) as [SideId, Role][]).map(([side, role]) => (
          <Invite key={side} url={joinUrl(code, side, role, via)} joined={!!joined[side]} s={s}
            label={role === 'guest' ? s.otherComputer : side === 'p1' ? s.phone1 : s.phone2} />
        ))}
      </div>
      {via && <p className="muted">{via === 'relay' ? s.lanHint : s.p2pHint}</p>}
    </>
  );
}
