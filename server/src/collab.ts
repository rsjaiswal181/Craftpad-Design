import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createId,
  type CollaboratorPresence,
  type CollabClientMessage,
  type CollabServerMessage,
} from '@craftpad/shared';
import type { ProjectStore } from './store.js';

interface RoomClient {
  clientId: string;
  projectId: string;
  socket: WebSocket;
  presence: CollaboratorPresence;
}

export class CollaborationHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Map<string, RoomClient>>();
  private readonly store: ProjectStore;

  constructor(store: ProjectStore) {
    this.store = store;
    this.wss = new WebSocketServer({ noServer: true });
    this.wss.on('connection', (socket) => this.handleConnection(socket));
  }

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    this.wss.handleUpgrade(request, socket, head, (ws) => {
      this.wss.emit('connection', ws, request);
    });
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      for (const clients of this.rooms.values()) {
        for (const client of clients.values()) {
          client.socket.terminate();
        }
      }
      this.rooms.clear();
      this.wss.close(() => resolve());
    });
  }

  private handleConnection(socket: WebSocket): void {
    let activeClient: RoomClient | null = null;

    socket.on('message', async (raw) => {
      let message: CollabClientMessage;
      try {
        message = JSON.parse(raw.toString()) as CollabClientMessage;
      } catch {
        return;
      }

      if (message.type === 'join') {
        const doc = await this.store.getProject(message.projectId);
        if (!doc) return;

        if (activeClient) {
          this.leaveRoom(activeClient);
        }

        const clientId = createId('peer');
        const room = this.getOrCreateRoom(message.projectId);
        const presence: CollaboratorPresence = {
          clientId,
          name: message.name.slice(0, 40) || 'Designer',
          color: message.color || '#6366f1',
          pageId: message.pageId || doc.activePageId,
          cursor: null,
          selection: [],
          lastSeen: Date.now(),
        };

        activeClient = {
          clientId,
          projectId: message.projectId,
          socket,
          presence,
        };
        room.set(clientId, activeClient);

        const initPayload: CollabServerMessage = {
          type: 'init',
          clientId,
          document: doc,
          peers: this.listPeers(room),
        };
        this.send(socket, initPayload);
        this.broadcastPresence(message.projectId);
        return;
      }

      if (!activeClient) return;

      if (message.type === 'presence') {
        activeClient.presence = {
          ...activeClient.presence,
          pageId: message.pageId,
          cursor: message.cursor,
          selection: message.selection,
          lastSeen: Date.now(),
        };
        this.broadcastPresence(activeClient.projectId, activeClient.clientId);
        return;
      }

      if (message.type === 'op') {
        const updated = await this.store.applyOp(activeClient.projectId, message.op);
        if (!updated) return;
        const broadcast: CollabServerMessage = {
          type: 'op_applied',
          opId: message.opId,
          authorId: activeClient.clientId,
          version: updated.version,
          op: message.op,
        };
        this.broadcast(activeClient.projectId, broadcast);
      }
    });

    socket.on('close', () => {
      if (activeClient) {
        this.leaveRoom(activeClient);
        activeClient = null;
      }
    });
  }

  private getOrCreateRoom(projectId: string): Map<string, RoomClient> {
    let room = this.rooms.get(projectId);
    if (!room) {
      room = new Map();
      this.rooms.set(projectId, room);
    }
    return room;
  }

  private leaveRoom(client: RoomClient): void {
    const room = this.rooms.get(client.projectId);
    if (!room) return;
    room.delete(client.clientId);
    if (room.size === 0) {
      this.rooms.delete(client.projectId);
    } else {
      this.broadcastPresence(client.projectId);
    }
  }

  private listPeers(room: Map<string, RoomClient>): CollaboratorPresence[] {
    return [...room.values()].map((c) => c.presence);
  }

  private broadcastPresence(projectId: string, exceptClientId?: string): void {
    const room = this.rooms.get(projectId);
    if (!room) return;
    const msg: CollabServerMessage = {
      type: 'presence_update',
      peers: this.listPeers(room),
    };
    this.broadcast(projectId, msg, exceptClientId);
  }

  private broadcast(projectId: string, msg: CollabServerMessage, exceptClientId?: string): void {
    const room = this.rooms.get(projectId);
    if (!room) return;
    for (const client of room.values()) {
      if (exceptClientId && client.clientId === exceptClientId) continue;
      this.send(client.socket, msg);
    }
  }

  private send(socket: WebSocket, msg: CollabServerMessage): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  }
}
