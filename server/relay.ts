// Passes messages between the page that runs a battle (the room's host) and the devices that join
// it. It runs inside the web server (see vite.config.ts) and understands nothing about the game.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

export const RELAY_PATH = '/relay';

interface Room {
  host: WebSocket;
  guests: Map<string, WebSocket>;
}

export function createRelay() {
  const rooms = new Map<string, Room>();
  const server = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const send = (socket: WebSocket | undefined, message: object) => socket?.readyState === 1 && socket.send(JSON.stringify(message));

  function host(socket: WebSocket, code: string): void {
    if (rooms.has(code)) return socket.close(4000, 'taken');
    const room: Room = { host: socket, guests: new Map() };
    rooms.set(code, room);
    socket.on('message', (raw) => {
      try {
        const { to, data } = JSON.parse(String(raw));
        send(room.guests.get(to), data);
      } catch {
        // not one of our messages
      }
    });
    socket.on('close', () => {
      rooms.delete(code);
      room.guests.forEach((g) => g.close(4001, 'closed'));
    });
  }

  function guest(socket: WebSocket, code: string, id: string): void {
    const room = rooms.get(code);
    if (!room) return socket.close(4001, 'no room');
    room.guests.get(id)?.close(4002, 'replaced');
    room.guests.set(id, socket);
    socket.on('message', (raw) => {
      try {
        send(room.host, { from: id, data: JSON.parse(String(raw)) });
      } catch {
        // not one of our messages
      }
    });
    socket.on('close', () => {
      if (room.guests.get(id) !== socket) return;
      room.guests.delete(id);
      send(room.host, { from: id, closed: true });
    });
  }

  /** For the web server's `upgrade` event; other paths (hot reload) are left alone. */
  return function upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(request.url ?? '', 'http://relay');
    if (url.pathname !== RELAY_PATH) return;
    const code = url.searchParams.get('room') ?? '';
    const id = url.searchParams.get('id');
    if (!/^[A-Z2-9]{6}$/.test(code)) return void socket.destroy();
    server.handleUpgrade(request, socket, head, (ws) => (id ? guest(ws, code, id.slice(0, 32)) : host(ws, code)));
  };
}
