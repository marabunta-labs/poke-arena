// Other devices (a phone used as a controller, or another computer) join the page that runs the
// battle. transport.ts carries the messages.
import { normalizeTeam } from '../engine/teams';
import { getTrainer, DEFAULT_RIVAL } from '../data/trainers';
import type { SideId } from '../engine/protocol';
import type { Config, SideConfig } from '../ui/config';
import { mirrorConfig } from './match';
import { openClient, openHost } from './transport';
import type { HostLink, Via } from './transport';
import type { Match, Prompt, Seat, SeatListener } from './match';

export type Role = 'controller' | 'guest';

type ToHost =
  | { t: 'hello'; side: SideId; role: Role; team?: SideConfig }
  | { t: 'choice'; choice: string }
  | { t: 'forfeit' };

type ToClient =
  | { t: 'start'; config: Config }
  | { t: 'lines'; lines: string[]; replay?: boolean }
  | { t: 'prompt'; prompt: Prompt | null }
  | { t: 'error'; message: string }
  | { t: 'full' };

const randomCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

interface Guest {
  id: string;
  open: boolean;
  role: Role;
  team?: SideConfig;
  unsubscribe?: () => void;
}

/** A guest's team arrives from the network: repair it like anything read from storage. */
function cleanSide(raw: SideConfig): SideConfig {
  return {
    name: String(raw?.name ?? '').slice(0, 18),
    trainer: getTrainer(String(raw?.trainer)) ? raw.trainer : DEFAULT_RIVAL,
    team: normalizeTeam(raw?.team),
  };
}

export class Room {
  readonly code = randomCode();
  private link: HostLink | null = null;
  private guests: Partial<Record<SideId, Guest>> = {};
  private match: { match: Match; config: Config } | null = null;
  private closed = false;

  /** `expected`: which sides another device may take, and as what. `onReady` says how they connect. */
  constructor(
    private expected: Partial<Record<SideId, Role>>,
    private onChange: (joined: Partial<Record<SideId, SideConfig | true>>) => void,
    onReady: (via: Via) => void,
    onError: () => void,
  ) {
    void openHost(this.code, {
      onMessage: (from, data) => this.receive(from, data as ToHost),
      onClose: (from) => {
        const guest = Object.values(this.guests).find((g) => g.id === from);
        if (guest) guest.open = false;
      },
      onError: () => !this.closed && onError(),
    }).then((link) => {
      if (this.closed) return link.close();
      this.link = link;
      onReady(link.via);
    });
  }

  private send(to: string, data: ToClient): void {
    this.link?.send(to, data);
  }

  private receive(from: string, message: ToHost): void {
    if (message?.t === 'hello') {
      const { side, role } = message;
      const current = this.guests[side];
      // Whoever took a seat keeps it; only the same device may come back to it.
      if (this.expected[side] !== role || (current && current.id !== from && current.open)) {
        this.send(from, { t: 'full' });
        return;
      }
      current?.unsubscribe?.();
      this.guests[side] = { id: from, open: true, role, team: message.team ? cleanSide(message.team) : current?.team };
      this.serve(side);
      this.onChange(Object.fromEntries(Object.entries(this.guests).map(([k, g]) => [k, g.team ?? true])));
      return;
    }
    const side = (Object.keys(this.guests) as SideId[]).find((s) => this.guests[s]!.id === from);
    if (!side || !this.match) return;
    if (message?.t === 'choice' && typeof message.choice === 'string') this.match.match.seat(side).choose(message.choice.slice(0, 200));
    if (message?.t === 'forfeit') this.match.match.seat(side).forfeit();
  }

  /** Connects the guests to a battle (a new one on a rematch). */
  play(match: Match, config: Config): void {
    this.match = { match, config };
    (Object.keys(this.guests) as SideId[]).forEach((side) => this.serve(side));
  }

  private serve(side: SideId): void {
    const guest = this.guests[side];
    if (!guest || !this.match) return;
    guest.unsubscribe?.();
    const send = (m: ToClient) => this.send(guest.id, m);
    const { match, config } = this.match;
    send({ t: 'start', config: side === 'p2' ? mirrorConfig(config) : config });
    guest.unsubscribe = match.seat(side).subscribe({
      onLines: (lines, replay) => send({ t: 'lines', lines, replay }),
      onPrompt: (prompt) => send({ t: 'prompt', prompt }),
      onError: (message) => send({ t: 'error', message }),
    });
  }

  close(): void {
    this.closed = true;
    Object.values(this.guests).forEach((g) => g.unsubscribe?.());
    this.link?.close();
  }
}

export type ClientStatus = 'connecting' | 'joined' | 'full' | 'lost';

export interface Client {
  seat: Seat;
  close(): void;
}

/** The other end: joins a room and behaves like a local seat. */
export function joinRoom(
  via: Via,
  code: string,
  side: SideId,
  role: Role,
  team: SideConfig | undefined,
  onStart: (config: Config) => void,
  onStatus: (status: ClientStatus) => void,
): Client {
  // Survives reloading the page, so the same phone gets its seat back.
  let id = sessionStorage.getItem('poke-arena:device');
  if (!id) sessionStorage.setItem('poke-arena:device', (id = Math.random().toString(36).slice(2)));

  const listeners = new Set<SeatListener>();
  let lines: string[] = [];
  let watched = false;
  let prompt: Prompt | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const receive = (m: ToClient) => {
    if (m.t === 'full') {
      closed = true;
      onStatus('full');
    } else if (m.t === 'start') {
      lines = [];
      watched = false;
      prompt = null;
      onStatus('joined');
      onStart(m.config);
    } else if (m.t === 'lines') {
      lines.push(...m.lines);
      listeners.forEach((l) => l.onLines?.(m.lines, m.replay));
    } else if (m.t === 'prompt') {
      prompt = m.prompt;
      listeners.forEach((l) => l.onPrompt?.(prompt));
    } else if (m.t === 'error') {
      listeners.forEach((l) => l.onError?.(m.message));
    }
  };

  const connect = () => {
    clearTimeout(retry);
    if (!closed) link.connect();
  };
  const link = openClient(via, code, id, {
    onOpen: () => link.send({ t: 'hello', side, role, team } satisfies ToHost),
    onMessage: (data) => receive(data as ToClient),
    onClose: () => {
      if (closed) return;
      onStatus('lost');
      retry = setTimeout(connect, 1500);
    },
  });
  const send = (m: ToHost) => link.send(m);

  onStatus('connecting');
  connect();
  // Phones drop the connection when the screen turns off.
  const wake = () => document.visibilityState === 'visible' && connect();
  document.addEventListener('visibilitychange', wake);

  return {
    seat: {
      side,
      subscribe(listener) {
        listeners.add(listener);
        if (listener.onLines) {
          if (lines.length) listener.onLines([...lines], watched);
          watched = true;
        }
        if (prompt) listener.onPrompt?.(prompt);
        return () => listeners.delete(listener);
      },
      choose(choice) {
        if (!send({ t: 'choice', choice })) return;
        prompt = null;
        listeners.forEach((l) => l.onPrompt?.(null));
      },
      forfeit: () => void send({ t: 'forfeit' }),
    },
    close() {
      closed = true;
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', wake);
      link.close();
    },
  };
}
