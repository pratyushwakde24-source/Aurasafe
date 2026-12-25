import type { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
}

const rooms = new Map<string, Set<SseClient>>();

export function addSseClient(code: string, client: SseClient): void {
  const key = code.trim().toUpperCase();
  if (!rooms.has(key)) {
    rooms.set(key, new Set());
  }
  rooms.get(key)!.add(client);
}

export function removeSseClient(code: string, client: SseClient): void {
  const key = code.trim().toUpperCase();
  const room = rooms.get(key);
  if (!room) return;
  room.delete(client);
  if (room.size === 0) {
    rooms.delete(key);
  }
}

export function broadcastToSession(code: string, event: string, data: unknown): void {
  const key = code.trim().toUpperCase();
  const room = rooms.get(key);
  if (!room || room.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of room) {
    try {
      client.res.write(payload);
    } catch {
      room.delete(client);
    }
  }
}
