// How messages travel between the page that runs a battle (the host) and the devices that join it:
//  - "relay": through the web server itself (server/relay.ts). Only exists with `npm run dev/lan/
//    preview`, but works on networks that block direct connections.
//  - "p2p": straight between the two devices (WebRTC). PeerJS's public server introduces them. This
//    is what a static site uses.
import { Peer } from 'peerjs';
import type { DataConnection } from 'peerjs';

export type Via = 'relay' | 'p2p';

export interface HostEvents {
  onMessage(from: string, data: unknown): void;
  onClose(from: string): void;
  onError(): void;
}

export interface HostLink {
  via: Via;
  send(to: string, data: object): void;
  close(): void;
}

export interface ClientEvents {
  onOpen(): void;
  onMessage(data: unknown): void;
  /** Lost the host; `connect` can be called again. */
  onClose(): void;
}

export interface ClientLink {
  /** Connects, unless already connected or connecting. */
  connect(): void;
  /** False if there is nobody to send to. */
  send(data: object): boolean;
  close(): void;
}

const relayUrl = (query: Record<string, string>) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/relay?${new URLSearchParams(query)}`;
const peerId = (code: string) => `poke-arena-${code}`;

/** The relay if this web server has one, otherwise peer to peer. */
export function openHost(code: string, events: HostEvents): Promise<HostLink> {
  return new Promise((resolve) => {
    const socket = new WebSocket(relayUrl({ room: code }));
    let opened = false;
    let closed = false;
    const fallBack = () => {
      if (opened) return;
      opened = true;
      socket.close();
      resolve(peerHost(code, events));
    };
    // A static server may leave the request hanging instead of refusing it.
    const timer = setTimeout(fallBack, 3000);
    socket.onerror = fallBack;
    socket.onopen = () => {
      if (opened) return;
      opened = true;
      clearTimeout(timer);
      socket.onmessage = (event) => {
        const { from, data, closed: gone } = JSON.parse(event.data);
        if (gone) events.onClose(from);
        else events.onMessage(from, data);
      };
      socket.onclose = () => !closed && events.onError();
      resolve({
        via: 'relay',
        send: (to, data) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ to, data })),
        close: () => {
          closed = true;
          socket.close();
        },
      });
    };
  });
}

function peerHost(code: string, events: HostEvents): HostLink {
  const peer = new Peer(peerId(code));
  const connections = new Map<string, DataConnection>();
  peer.on('error', () => events.onError());
  // The public server drops idle hosts now and then; without this nobody else could join.
  peer.on('disconnected', () => !peer.destroyed && peer.reconnect());
  peer.on('connection', (conn) => {
    // The device's own id, so that it keeps its seat when it comes back.
    const id = String((conn.metadata as { id?: unknown })?.id ?? conn.peer);
    conn.on('open', () => connections.set(id, conn));
    conn.on('data', (data) => {
      connections.set(id, conn);
      events.onMessage(id, data);
    });
    conn.on('close', () => {
      if (connections.get(id) !== conn) return;
      connections.delete(id);
      events.onClose(id);
    });
  });
  return {
    via: 'p2p',
    send: (to, data) => void connections.get(to)?.send(data),
    close: () => peer.destroy(),
  };
}

export function openClient(via: Via, code: string, id: string, events: ClientEvents): ClientLink {
  return via === 'relay' ? relayClient(code, id, events) : peerClient(code, id, events);
}

function relayClient(code: string, id: string, events: ClientEvents): ClientLink {
  let socket: WebSocket | null = null;
  let closed = false;
  return {
    connect() {
      if (closed || (socket && socket.readyState <= WebSocket.OPEN)) return;
      socket = new WebSocket(relayUrl({ room: code, id }));
      socket.onopen = () => events.onOpen();
      socket.onmessage = (event) => events.onMessage(JSON.parse(event.data));
      socket.onclose = () => !closed && events.onClose();
    },
    send(data) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(data));
      return true;
    },
    close() {
      closed = true;
      socket?.close();
    },
  };
}

function peerClient(code: string, id: string, events: ClientEvents): ClientLink {
  const peer = new Peer();
  let conn: DataConnection | null = null;
  let closed = false;
  let pending: ReturnType<typeof setTimeout> | undefined;
  const lost = () => {
    if (closed) return;
    clearTimeout(pending);
    conn?.close();
    conn = null;
    events.onClose();
  };
  const connect = () => {
    if (closed || conn) return;
    if (peer.disconnected) peer.reconnect();
    if (!peer.open) return; // `open` calls back here
    const next = peer.connect(peerId(code), { reliable: true, metadata: { id } });
    conn = next;
    // A blocked network never answers: give up and let the caller retry.
    pending = setTimeout(() => !next.open && lost(), 12_000);
    next.on('open', () => {
      clearTimeout(pending);
      events.onOpen();
    });
    next.on('data', (data) => events.onMessage(data));
    next.on('close', () => conn === next && lost());
  };
  peer.on('open', connect);
  peer.on('error', lost);
  return {
    connect,
    send(data) {
      if (!conn?.open) return false;
      void conn.send(data);
      return true;
    },
    close() {
      closed = true;
      clearTimeout(pending);
      peer.destroy();
    },
  };
}
