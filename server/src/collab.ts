import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createId,
  isSafeIdentifier,
  validateDesignDocument,
  validateDesignOperation,
  type CollaboratorPresence,
  type CollabClientMessage,
  type CollabServerMessage,
} from '@craftpad/shared';
import {
  extractAuthToken,
  isAllowedOrigin,
  type AuthenticatedUser,
  type SessionManager,
} from './auth.js';
import type { ProjectStore } from './store.js';

interface RoomClient {
  clientId: string;
  projectId: string;
  user: AuthenticatedUser;
  socket: WebSocket;
  presence: CollaboratorPresence;
  windowStart: number;
  msgCount: number;
}

const MAX_WS_PAYLOAD_BYTES = 1024 * 1024;
const MAX_WS_MSGS_PER_SEC = 120;

export class CollaborationHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Map<string, RoomClient>>();
  private readonly recentOps = new Map<string, Set<string>>();
  private readonly store: ProjectStore;
  private readonly sessions: SessionManager;
  private readonly getPort: () => number;
  private readonly extraOrigins: string[];

  constructor(
    store: ProjectStore,
    sessions: SessionManager,
    getPort: () => number,
    extraOrigins: string[] = [],
  ) {
    this.store = store;
    this.sessions = sessions;
    this.getPort = getPort;
    this.extraOrigins = extraOrigins;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_PAYLOAD_BYTES });
    this.wss.on('connection', (socket: WebSocket, _request: IncomingMessage, user: AuthenticatedUser) =>
      this.handleConnection(socket, user),
    );
  }

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    if (!isAllowedOrigin(request.headers.origin, this.getPort(), this.extraOrigins)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const { token } = extractAuthToken(request);
    const user = this.sessions.verifyToken(token);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(request, socket, head, (ws) => {
      this.wss.emit('connection', ws, request, user);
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

  private handleConnection(socket: WebSocket, user: AuthenticatedUser): void {
    let activeClient: RoomClient | null = null;
    let rateStart = Date.now();
    let rateCount = 0;

    socket.on('message', async (raw) => {
      const now = Date.now();
      if (now - rateStart >= 1000) {
        rateStart = now;
        rateCount = 0;
      }
      rateCount += 1;
      if (rateCount > MAX_WS_MSGS_PER_SEC) {
        socket.close(1008, 'Rate limit exceeded');
        return;
      }

      let message: CollabClientMessage;
      try {
        message = JSON.parse(raw.toString()) as CollabClientMessage;
      } catch {
        return;
      }

      if (!message || typeof message !== 'object') return;

      if (message.type === 'join') {
        if (!isSafeIdentifier(message.projectId)) return;
        const doc = await this.store.getProject(message.projectId);
        if (!doc) return;

        if (activeClient) {
          this.leaveRoom(activeClient);
        }

        const clientId = createId('peer');
        const room = this.getOrCreateRoom(message.projectId);
        const pageId =
          isSafeIdentifier(message.pageId) && doc.pages.some((p) => p.id === message.pageId)
            ? message.pageId
            : doc.activePageId;

        const presence: CollaboratorPresence = {
          clientId,
          name: user.name,
          color: user.color,
          pageId,
          cursor: null,
          selection: [],
          lastSeen: Date.now(),
        };

        activeClient = {
          clientId,
          projectId: message.projectId,
          user,
          socket,
          presence,
          windowStart: Date.now(),
          msgCount: 0,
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
        const cursor =
          message.cursor &&
          typeof message.cursor.x === 'number' &&
          Number.isFinite(message.cursor.x) &&
          typeof message.cursor.y === 'number' &&
          Number.isFinite(message.cursor.y)
            ? { x: message.cursor.x, y: message.cursor.y }
            : null;
        const selection = Array.isArray(message.selection)
          ? message.selection.filter((id): id is string => isSafeIdentifier(id)).slice(0, 100)
          : [];
        const pageId = isSafeIdentifier(message.pageId) ? message.pageId : activeClient.presence.pageId;

        activeClient.presence = {
          ...activeClient.presence,
          pageId,
          cursor,
          selection,
          lastSeen: Date.now(),
        };
        this.broadcastPresence(activeClient.projectId, activeClient.clientId);
        return;
      }

      if (message.type === 'op') {
        if (!isSafeIdentifier(message.opId)) return;
        const validated = validateDesignOperation(message.op);
        if (!validated.ok) return;

        // Idempotent op deduplication on reconnect queue replay
        let seen = this.recentOps.get(activeClient.projectId);
        if (!seen) {
          seen = new Set<string>();
          this.recentOps.set(activeClient.projectId, seen);
        }
        if (seen.has(message.opId)) {
          const cur = await this.store.getProject(activeClient.projectId);
          if (cur) {
            this.send(socket, {
              type: 'op_applied',
              opId: message.opId,
              authorId: activeClient.clientId,
              version: cur.version,
              op: validated.op,
            });
          }
          return;
        }
        seen.add(message.opId);
        if (seen.size > 500) {
          const first = seen.values().next().value;
          if (first) seen.delete(first);
        }

        const updated = await this.store.applyOp(activeClient.projectId, validated.op);
        if (!updated) return;

        const broadcast: CollabServerMessage = {
          type: 'op_applied',
          opId: message.opId,
          authorId: activeClient.clientId,
          version: updated.version,
          op: validated.op,
        };
        this.broadcast(activeClient.projectId, broadcast);
        return;
      }

      if (message.type === 'replace_document') {
        if (!isSafeIdentifier(message.opId)) return;
        const validated = validateDesignDocument(message.document);
        if (!validated.ok) return;
        const current = await this.store.getProject(activeClient.projectId);
        if (!current) return;
        const saved = await this.store.saveDocument({
          ...validated.document,
          id: current.id,
          version: Math.max(current.version + 1, validated.document.version),
        });
        const broadcast: CollabServerMessage = {
          type: 'document_replaced',
          opId: message.opId,
          authorId: activeClient.clientId,
          document: saved,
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
      this.recentOps.delete(client.projectId);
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
