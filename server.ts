import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import QRCode from 'qrcode';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  Attachment,
  ChatMessage,
  ClientEvent,
  HubConfig,
  MessageReplyRef,
  Peer,
  Room,
  ServerEvent,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'lanline-store.json');

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_MESSAGE_LENGTH = 4000;
const MAX_ROOM_NAME_LENGTH = 36;
const MAX_ROOM_TOPIC_LENGTH = 120;
const MAX_USER_NAME_LENGTH = 32;
const MAX_HUB_NAME_LENGTH = 36;
const MAX_MESSAGES_PER_ROOM = 1000;
const MAX_ATTACHMENTS_PER_MSG = 4;

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MIME_EXT_MAP = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['application/pdf', '.pdf'],
  ['text/plain', '.txt'],
  ['text/csv', '.csv'],
  ['application/json', '.json'],
  ['application/zip', '.zip'],
  ['audio/mpeg', '.mp3'],
  ['audio/wav', '.wav'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
]);

const ALLOWED_EXT_MIME_MAP = new Map<string, string>([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.pdf', 'application/pdf'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.csv', 'text/csv; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.zip', 'application/zip'],
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
]);

const ALLOWED_COLORS = [
  '#3B82F6',
  '#2563EB',
  '#0D9488',
  '#06B6D4',
  '#8B5CF6',
  '#7C3AED',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#EF4444',
  '#6366F1',
];

const ALLOWED_REACTIONS = new Set(['👍', '❤️', '😂', '🎉', '👀', '🔥', '✅', '🚀']);

interface StoredMessage extends ChatMessage {
  authorTokenHash?: string;
}

interface StoredFileMeta {
  id: string;
  storedFilename: string;
  originalName: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  createdAt: number;
}

interface StoreData {
  hub: HubConfig;
  rooms: Room[];
  messages: StoredMessage[];
  files: StoredFileMeta[];
}

function ensureDirs(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function normalizeRemoteIp(raw: string | undefined): string {
  if (!raw) return 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function getLocalIPv4Addresses(): string[] {
  const interfaces = os.networkInterfaces();
  const preferred: string[] = [];
  const other: string[] = [];
  const linkLocal: string[] = [];

  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name];
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        if (
          info.address.startsWith('192.168.') ||
          info.address.startsWith('10.') ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address)
        ) {
          preferred.push(info.address);
        } else if (info.address.startsWith('169.254.')) {
          linkLocal.push(info.address);
        } else {
          other.push(info.address);
        }
      }
    }
  }

  return Array.from(new Set([...preferred, ...other, ...linkLocal]));
}

/**
 * Determine whether a direct TCP peer IP belongs to the local host machine.
 * Uses socket.remoteAddress exclusively so LAN guests cannot spoof host status.
 */
function isHostSocketAddress(rawRemote: string | undefined): boolean {
  const ip = normalizeRemoteIp(rawRemote);
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  const hostIps = getLocalIPv4Addresses();
  return hostIps.includes(ip);
}

function sanitizeRoomSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_ROOM_NAME_LENGTH);
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function sanitizeColor(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_COLORS.includes(raw)) {
    return raw;
  }
  return ALLOWED_COLORS[0];
}

function createDefaultStore(): StoreData {
  const now = Date.now();
  const hostLabel = os.hostname() && os.hostname() !== 'localhost' ? `${os.hostname()} Hub` : 'LANline Hub';

  const rooms: Room[] = [
    {
      id: 'general',
      name: 'general',
      topic: 'Open local chat for everyone connected to your IP',
      createdAt: now - 3600_000 * 4,
      createdBy: 'Host',
      isDefault: true,
    },
    {
      id: 'projects',
      name: 'projects',
      topic: 'Coordinate tasks, share notes, and drop code snippets',
      createdAt: now - 3600_000 * 3,
      createdBy: 'Host',
    },
    {
      id: 'media-share',
      name: 'media-share',
      topic: 'Fast peer-to-peer file & photo drops over local Wi-Fi',
      createdAt: now - 3600_000 * 2,
      createdBy: 'Host',
    },
    {
      id: 'random',
      name: 'random',
      topic: 'Casual chat, music links, and hangouts',
      createdAt: now - 3600_000,
      createdBy: 'Host',
    },
  ];

  const messages: StoredMessage[] = [
    {
      id: 'sys-welcome-1',
      clientMsgId: 'sys-welcome-1',
      roomId: 'general',
      authorId: 'system',
      authorName: 'Host Server',
      authorColor: '#3B82F6',
      text: 'Direct-IP local server is live. Anyone on your Wi-Fi or hotspot can open your IP address in their browser to join this room instantly — no internet or accounts required.',
      attachments: [],
      reactions: {},
      pinned: true,
      isSystem: true,
      createdAt: now - 3600_000 * 2,
    },
    {
      id: 'sys-welcome-2',
      clientMsgId: 'sys-welcome-2',
      roomId: 'general',
      authorId: 'system',
      authorName: 'Host Server',
      authorColor: '#3B82F6',
      text: 'Share your local link or scan the QR code from the sidebar. Press `Ctrl+K` (or `⌘K`) anytime to jump channels, search history, or copy your join address.',
      attachments: [],
      reactions: {},
      pinned: false,
      isSystem: true,
      createdAt: now - 3600_000 * 1.4,
    },
    {
      id: 'sys-projects-1',
      clientMsgId: 'sys-projects-1',
      roomId: 'projects',
      authorId: 'system',
      authorName: 'Host Server',
      authorColor: '#0D9488',
      text: 'Drop code with triple backticks, reply directly to any message, react, or pin notes for everyone on the network.',
      attachments: [],
      reactions: {},
      pinned: true,
      isSystem: true,
      createdAt: now - 3600_000 * 1.2,
    },
    {
      id: 'sys-media-1',
      clientMsgId: 'sys-media-1',
      roomId: 'media-share',
      authorId: 'system',
      authorName: 'Host Server',
      authorColor: '#8B5CF6',
      text: 'Drag and drop images, PDFs, text files, or audio clips anywhere on the chat window to share directly over your local network (up to 5 MB per file).',
      attachments: [],
      reactions: {},
      pinned: true,
      isSystem: true,
      createdAt: now - 3600_000,
    },
    {
      id: 'sys-random-1',
      clientMsgId: 'sys-random-1',
      roomId: 'random',
      authorId: 'system',
      authorName: 'Host Server',
      authorColor: '#F59E0B',
      text: 'Off-topic chat for everyone hanging out locally.',
      attachments: [],
      reactions: {},
      pinned: false,
      isSystem: true,
      createdAt: now - 1800_000,
    },
  ];

  return {
    hub: {
      name: hostLabel,
      allowGuestChannels: true,
    },
    rooms,
    messages,
    files: [],
  };
}

function loadStore(): StoreData {
  ensureDirs();
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<StoreData>;
      if (Array.isArray(parsed.rooms) && Array.isArray(parsed.messages)) {
        return {
          hub: parsed.hub && typeof parsed.hub.name === 'string'
            ? {
                name: sanitizeText(parsed.hub.name, MAX_HUB_NAME_LENGTH) || 'LANline Hub',
                allowGuestChannels: parsed.hub.allowGuestChannels !== false,
              }
            : { name: 'LANline Hub', allowGuestChannels: true },
          rooms: parsed.rooms,
          messages: parsed.messages,
          files: Array.isArray(parsed.files) ? parsed.files : [],
        };
      }
    }
  } catch (err) {
    console.warn('Could not read existing store, initializing fresh store:', (err as Error).message);
  }
  const initial = createDefaultStore();
  saveStoreNow(initial);
  return initial;
}

function saveStoreNow(data: StoreData): void {
  ensureDirs();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSave(store: StoreData): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      saveStoreNow(store);
    } catch (err) {
      console.error('Failed to persist store:', (err as Error).message);
    }
  }, 150);
}

function publicMessage(msg: StoredMessage): ChatMessage {
  const { authorTokenHash: _hidden, ...rest } = msg;
  return { ...rest, status: 'synced' };
}

async function startServer(): Promise<void> {
  const store = loadStore();
  const startedAt = Date.now();
  const app = express();
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 128 * 1024 });

  app.use(express.json({ limit: '8mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  interface ClientSession {
    ws: WebSocket;
    clientId: string;
    clientTokenHash: string;
    name: string;
    color: string;
    deviceLabel: string;
    activeRoomId: string;
    connectedAt: number;
    lastActiveAt: number;
    joined: boolean;
    isHost: boolean;
    remoteIp: string;
  }

  const sessions = new Set<ClientSession>();
  const typingByRoom = new Map<string, Map<string, { name: string; color: string; expiresAt: number }>>();

  function getPeerList(): Peer[] {
    const byId = new Map<string, Peer>();
    for (const s of sessions) {
      if (!s.joined) continue;
      const existing = byId.get(s.clientId);
      if (existing) {
        existing.connections += 1;
        existing.lastActiveAt = Math.max(existing.lastActiveAt, s.lastActiveAt);
        existing.name = s.name;
        existing.color = s.color;
        existing.activeRoomId = s.activeRoomId;
        existing.isHost = existing.isHost || s.isHost;
      } else {
        byId.set(s.clientId, {
          clientId: s.clientId,
          name: s.name,
          color: s.color,
          deviceLabel: s.deviceLabel,
          connectedAt: s.connectedAt,
          lastActiveAt: s.lastActiveAt,
          activeRoomId: s.activeRoomId,
          connections: 1,
          isHost: s.isHost,
          remoteIp: s.remoteIp,
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (a.isHost && !b.isHost) return -1;
      if (!a.isHost && b.isHost) return 1;
      return a.name.localeCompare(b.name);
    });
  }

  function sendTo(ws: WebSocket, event: ServerEvent): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }

  function broadcast(event: ServerEvent, exclude?: WebSocket): void {
    const payload = JSON.stringify(event);
    for (const s of sessions) {
      if (s.joined && s.ws !== exclude && s.ws.readyState === WebSocket.OPEN) {
        s.ws.send(payload);
      }
    }
  }

  function broadcastPeerList(): void {
    broadcast({ type: 'peer:list', peers: getPeerList() });
  }

  function emitTypingUpdate(roomId: string): void {
    const roomMap = typingByRoom.get(roomId);
    const now = Date.now();
    const active: Array<{ clientId: string; name: string; color: string }> = [];
    if (roomMap) {
      for (const [cid, entry] of roomMap.entries()) {
        if (entry.expiresAt <= now) {
          roomMap.delete(cid);
        } else {
          active.push({ clientId: cid, name: entry.name, color: entry.color });
        }
      }
    }
    broadcast({ type: 'typing:update', roomId, typingPeers: active });
  }

  function clearTypingForPeer(clientId: string, roomId?: string): void {
    if (roomId) {
      const m = typingByRoom.get(roomId);
      if (m && m.delete(clientId)) emitTypingUpdate(roomId);
      return;
    }
    for (const [rid, m] of typingByRoom.entries()) {
      if (m.delete(clientId)) emitTypingUpdate(rid);
    }
  }

  const typingSweep = setInterval(() => {
    const now = Date.now();
    for (const [rid, m] of typingByRoom.entries()) {
      let changed = false;
      for (const [cid, entry] of m.entries()) {
        if (entry.expiresAt <= now) {
          m.delete(cid);
          changed = true;
        }
      }
      if (changed) emitTypingUpdate(rid);
    }
  }, 2000);
  typingSweep.unref();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, peers: getPeerList().length, rooms: store.rooms.length, hub: store.hub });
  });

  app.get('/api/network-info', async (req, res) => {
    const addresses = getLocalIPv4Addresses();
    const proto = req.protocol || 'http';
    const hostHeader = req.get('host');
    const primaryAddress = addresses[0];
    const primaryUrl = primaryAddress
      ? `http://${primaryAddress}:${PORT}`
      : hostHeader
        ? `${proto}://${hostHeader}`
        : `http://localhost:${PORT}`;

    const viewerIp = normalizeRemoteIp(req.socket.remoteAddress);
    const isHost = isHostSocketAddress(req.socket.remoteAddress);

    let qrSvg = '';
    try {
      qrSvg = await QRCode.toString(primaryUrl, {
        type: 'svg',
        margin: 1,
        width: 220,
        color: {
          dark: '#090B10',
          light: '#FFFFFF',
        },
      });
    } catch {
      qrSvg = '';
    }

    res.json({
      hostname: os.hostname(),
      port: PORT,
      addresses,
      primaryUrl,
      qrSvg,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      connectedPeers: getPeerList().length,
      offlineReady: true,
      hub: store.hub,
      viewerIp,
      isHost,
    });
  });

  app.get('/api/export/:roomId', (req, res) => {
    const roomId = sanitizeRoomSlug(req.params.roomId || '');
    const room = store.rooms.find((r) => r.id === roomId);
    if (!room) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    const msgs = store.messages
      .filter((m) => m.roomId === room.id && !m.deleted)
      .map(publicMessage);

    const payload = {
      hub: store.hub.name,
      channel: room.name,
      topic: room.topic,
      exportedAt: new Date().toISOString(),
      messageCount: msgs.length,
      messages: msgs,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lanline-${room.id}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  app.post('/api/upload', (req, res) => {
    try {
      const { name, mimeType, dataBase64 } = req.body as {
        name?: unknown;
        mimeType?: unknown;
        dataBase64?: unknown;
      };

      if (typeof name !== 'string' || typeof dataBase64 !== 'string') {
        res.status(400).json({ error: 'Invalid upload payload.' });
        return;
      }

      const cleanMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
      const ext = MIME_EXT_MAP.get(cleanMime);
      if (!ext) {
        res.status(415).json({ error: 'Unsupported file type. Allowed: images, PDF, TXT, CSV, JSON, ZIP, MP3, WAV, MP4, WebM.' });
        return;
      }

      const base64Body = dataBase64.includes(',') ? dataBase64.slice(dataBase64.indexOf(',') + 1) : dataBase64;
      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'File must be between 1 byte and 5 MB.' });
        return;
      }

      const id = crypto.randomUUID();
      const storedFilename = `${id}${ext}`;
      const resolvedPath = path.resolve(UPLOAD_DIR, storedFilename);
      if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file path.' });
        return;
      }

      ensureDirs();
      fs.writeFileSync(resolvedPath, buffer);

      const safeOriginalName = path.basename(name).replace(/[^\w.\- ()]/g, '_').slice(0, 120) || `file${ext}`;
      const isImage = ALLOWED_IMAGE_MIMES.has(cleanMime);

      const meta: StoredFileMeta = {
        id,
        storedFilename,
        originalName: safeOriginalName,
        mimeType: cleanMime,
        size: buffer.length,
        isImage,
        createdAt: Date.now(),
      };

      store.files.push(meta);
      scheduleSave(store);

      const attachment: Attachment = {
        id,
        name: safeOriginalName,
        mimeType: cleanMime,
        size: buffer.length,
        url: `/api/files/${id}`,
        isImage,
      };

      res.status(201).json({ attachment });
    } catch (err) {
      console.error('Upload error:', (err as Error).message);
      res.status(500).json({ error: 'Failed to store uploaded file.' });
    }
  });

  app.get('/api/files/:id', (req, res) => {
    const fileId = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const meta = store.files.find((f) => f.id === fileId);
    if (!meta) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, meta.storedFilename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'File missing on disk.' });
      return;
    }

    const ext = path.extname(meta.storedFilename).toLowerCase();
    const contentType = ALLOWED_EXT_MIME_MAP.get(ext) || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');

    const safeDownloadName = meta.originalName.replace(/["\\\r\n]/g, '_');
    const disposition = meta.isImage && req.query.download !== '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeDownloadName}"`);
    fs.createReadStream(resolvedPath).pipe(res);
  });

  // WebSocket handling
  wss.on('connection', (ws, req) => {
    const remoteIp = normalizeRemoteIp(req.socket.remoteAddress);
    const isHost = isHostSocketAddress(req.socket.remoteAddress);

    const session: ClientSession = {
      ws,
      clientId: '',
      clientTokenHash: '',
      name: 'Guest',
      color: ALLOWED_COLORS[0],
      deviceLabel: 'Browser',
      activeRoomId: store.rooms[0]?.id || 'general',
      connectedAt: Date.now(),
      lastActiveAt: Date.now(),
      joined: false,
      isHost,
      remoteIp,
    };
    sessions.add(session);

    ws.on('message', (rawData) => {
      let event: ClientEvent;
      try {
        event = JSON.parse(rawData.toString()) as ClientEvent;
      } catch {
        sendTo(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
        return;
      }

      session.lastActiveAt = Date.now();

      if (event.type === 'ping') {
        sendTo(ws, { type: 'pong', serverTime: Date.now() });
        return;
      }

      if (event.type === 'peer:join') {
        const clientId = typeof event.clientId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(event.clientId)
          ? event.clientId
          : crypto.randomUUID();
        const clientToken = typeof event.clientToken === 'string' && event.clientToken.length >= 16
          ? event.clientToken
          : crypto.randomBytes(16).toString('hex');
        const name = sanitizeText(event.name, MAX_USER_NAME_LENGTH) || `Guest ${clientId.slice(0, 4)}`;
        const color = sanitizeColor(event.color);
        const deviceLabel = sanitizeText(event.deviceLabel, 24) || 'Browser';
        const roomExists = store.rooms.some((r) => r.id === event.activeRoomId);

        session.clientId = clientId;
        session.clientTokenHash = hashToken(clientToken);
        session.name = name;
        session.color = color;
        session.deviceLabel = deviceLabel;
        session.activeRoomId = roomExists ? event.activeRoomId : (store.rooms[0]?.id || 'general');
        session.joined = true;

        sendTo(ws, {
          type: 'init',
          rooms: store.rooms,
          messages: store.messages.filter((m) => !m.deleted).map(publicMessage),
          peers: getPeerList(),
          selfClientId: session.clientId,
          selfIsHost: session.isHost,
          hub: store.hub,
          serverTime: Date.now(),
        });

        broadcastPeerList();
        return;
      }

      if (!session.joined) {
        sendTo(ws, { type: 'error', message: 'Please join the session first.' });
        return;
      }

      switch (event.type) {
        case 'peer:update': {
          const nextName = sanitizeText(event.name, MAX_USER_NAME_LENGTH);
          if (nextName) session.name = nextName;
          session.color = sanitizeColor(event.color);
          if (event.activeRoomId && store.rooms.some((r) => r.id === event.activeRoomId)) {
            session.activeRoomId = event.activeRoomId;
          }
          for (const s of sessions) {
            if (s.clientId === session.clientId) {
              s.name = session.name;
              s.color = session.color;
            }
          }
          broadcastPeerList();
          break;
        }

        case 'host:update': {
          if (!session.isHost) {
            sendTo(ws, { type: 'error', message: 'Only the host computer can update hub settings.' });
            return;
          }
          const nextHubName = sanitizeText(event.name, MAX_HUB_NAME_LENGTH);
          if (nextHubName) store.hub.name = nextHubName;
          store.hub.allowGuestChannels = Boolean(event.allowGuestChannels);
          scheduleSave(store);
          broadcast({ type: 'hub:updated', hub: store.hub });
          break;
        }

        case 'host:kick': {
          if (!session.isHost) {
            sendTo(ws, { type: 'error', message: 'Only the host computer can remove connected guests.' });
            return;
          }
          const targetId = typeof event.targetClientId === 'string' ? event.targetClientId : '';
          if (!targetId || targetId === session.clientId) return;

          for (const s of Array.from(sessions)) {
            if (s.clientId === targetId && !s.isHost) {
              sendTo(s.ws, { type: 'kicked', reason: `Removed from ${store.hub.name} by host.` });
              clearTypingForPeer(s.clientId);
              s.joined = false;
              sessions.delete(s);
              s.ws.close(1000, 'Removed by host');
            }
          }
          broadcastPeerList();
          break;
        }

        case 'room:select': {
          if (store.rooms.some((r) => r.id === event.roomId)) {
            clearTypingForPeer(session.clientId, session.activeRoomId);
            session.activeRoomId = event.roomId;
            broadcastPeerList();
          }
          break;
        }

        case 'room:create': {
          if (!store.hub.allowGuestChannels && !session.isHost) {
            sendTo(ws, { type: 'error', message: 'The host has locked channel creation for guests.' });
            return;
          }
          const slug = sanitizeRoomSlug(typeof event.name === 'string' ? event.name : '');
          if (!slug || slug.length < 2) {
            sendTo(ws, { type: 'error', message: 'Channel name must be at least 2 characters.' });
            return;
          }
          if (store.rooms.some((r) => r.id === slug)) {
            sendTo(ws, { type: 'error', message: `Channel #${slug} already exists.` });
            return;
          }
          const topic = sanitizeText(event.topic, MAX_ROOM_TOPIC_LENGTH) || `Local chat channel created by ${session.name}`;
          const newRoom: Room = {
            id: slug,
            name: slug,
            topic,
            createdAt: Date.now(),
            createdBy: session.name,
          };
          store.rooms.push(newRoom);
          const welcomeMsg: StoredMessage = {
            id: `sys-${slug}-${Date.now()}`,
            clientMsgId: `sys-${slug}-${Date.now()}`,
            roomId: slug,
            authorId: 'system',
            authorName: 'Host Server',
            authorColor: session.color,
            text: `${session.name} created #${slug}. ${topic}`,
            attachments: [],
            reactions: {},
            pinned: false,
            isSystem: true,
            createdAt: Date.now(),
          };
          store.messages.push(welcomeMsg);
          scheduleSave(store);

          broadcast({ type: 'room:created', room: newRoom });
          broadcast({ type: 'message:created', message: publicMessage(welcomeMsg) });
          break;
        }

        case 'room:clear': {
          if (!session.isHost) {
            sendTo(ws, { type: 'error', message: 'Only the host computer can clear channel history.' });
            return;
          }
          const room = store.rooms.find((r) => r.id === event.roomId);
          if (!room) return;
          store.messages = store.messages.filter((m) => m.roomId !== room.id);
          const sysMsg: StoredMessage = {
            id: `sys-clear-${Date.now()}`,
            clientMsgId: `sys-clear-${Date.now()}`,
            roomId: room.id,
            authorId: 'system',
            authorName: 'Host Server',
            authorColor: '#3B82F6',
            text: `Channel history cleared by host (${session.name}).`,
            attachments: [],
            reactions: {},
            pinned: false,
            isSystem: true,
            createdAt: Date.now(),
          };
          store.messages.push(sysMsg);
          scheduleSave(store);
          broadcast({ type: 'room:cleared', roomId: room.id, systemMessage: publicMessage(sysMsg) });
          break;
        }

        case 'message:send': {
          const room = store.rooms.find((r) => r.id === event.roomId);
          if (!room) {
            sendTo(ws, { type: 'error', message: 'Channel not found.', clientMsgId: event.clientMsgId });
            return;
          }
          const clientMsgId = sanitizeText(event.clientMsgId, 80);
          if (!clientMsgId) return;

          const duplicate = store.messages.find((m) => m.clientMsgId === clientMsgId && !m.deleted);
          if (duplicate) {
            sendTo(ws, { type: 'message:created', message: publicMessage(duplicate) });
            return;
          }

          const text = sanitizeText(event.text, MAX_MESSAGE_LENGTH);
          const validAttachments: Attachment[] = [];
          if (Array.isArray(event.attachments)) {
            for (const att of event.attachments.slice(0, MAX_ATTACHMENTS_PER_MSG)) {
              if (att && typeof att.id === 'string' && /^[0-9a-f-]{36}$/i.test(att.id)) {
                const storedMeta = store.files.find((f) => f.id === att.id);
                if (storedMeta) {
                  validAttachments.push({
                    id: storedMeta.id,
                    name: storedMeta.originalName,
                    mimeType: storedMeta.mimeType,
                    size: storedMeta.size,
                    url: `/api/files/${storedMeta.id}`,
                    isImage: storedMeta.isImage,
                  });
                }
              }
            }
          }

          if (!text && validAttachments.length === 0) return;

          let replyTo: MessageReplyRef | undefined;
          if (typeof event.replyToId === 'string' && event.replyToId) {
            const target = store.messages.find((m) => m.id === event.replyToId && !m.deleted);
            if (target) {
              replyTo = {
                id: target.id,
                authorName: target.authorName,
                authorColor: target.authorColor,
                textPreview: target.text
                  ? target.text.slice(0, 120)
                  : target.attachments.length > 0
                    ? `Attachment: ${target.attachments[0].name}`
                    : 'Message',
              };
            }
          }

          const created: StoredMessage = {
            id: `msg-${crypto.randomUUID()}`,
            clientMsgId,
            roomId: room.id,
            authorId: session.clientId,
            authorTokenHash: session.clientTokenHash,
            authorName: session.name,
            authorColor: session.color,
            authorIsHost: session.isHost,
            text,
            attachments: validAttachments,
            replyTo,
            reactions: {},
            pinned: false,
            createdAt: Date.now(),
          };

          store.messages.push(created);

          const roomMsgs = store.messages.filter((m) => m.roomId === room.id && !m.isSystem);
          if (roomMsgs.length > MAX_MESSAGES_PER_ROOM) {
            const removeId = roomMsgs[0].id;
            const idx = store.messages.findIndex((m) => m.id === removeId);
            if (idx >= 0) store.messages.splice(idx, 1);
          }

          scheduleSave(store);
          clearTypingForPeer(session.clientId, room.id);
          broadcast({ type: 'message:created', message: publicMessage(created) });
          break;
        }

        case 'message:edit': {
          const target = store.messages.find((m) => m.id === event.messageId && !m.deleted);
          if (!target || target.isSystem) return;
          if (target.authorTokenHash !== session.clientTokenHash) {
            sendTo(ws, { type: 'error', message: 'You can only edit your own messages.' });
            return;
          }
          const nextText = sanitizeText(event.text, MAX_MESSAGE_LENGTH);
          if (!nextText && target.attachments.length === 0) return;
          target.text = nextText;
          target.editedAt = Date.now();
          scheduleSave(store);
          broadcast({ type: 'message:updated', message: publicMessage(target) });
          break;
        }

        case 'message:delete': {
          const target = store.messages.find((m) => m.id === event.messageId && !m.deleted);
          if (!target || target.isSystem) return;
          if (target.authorTokenHash !== session.clientTokenHash && !session.isHost) {
            sendTo(ws, { type: 'error', message: 'You can only delete your own messages.' });
            return;
          }
          target.deleted = true;
          scheduleSave(store);
          broadcast({ type: 'message:deleted', messageId: target.id, roomId: target.roomId });
          break;
        }

        case 'message:react': {
          const target = store.messages.find((m) => m.id === event.messageId && !m.deleted);
          if (!target) return;
          if (typeof event.emoji !== 'string' || !ALLOWED_REACTIONS.has(event.emoji)) return;

          const current = target.reactions[event.emoji] ? [...target.reactions[event.emoji]] : [];
          const existingIdx = current.indexOf(session.clientId);
          if (existingIdx >= 0) {
            current.splice(existingIdx, 1);
          } else {
            current.push(session.clientId);
          }
          if (current.length === 0) {
            delete target.reactions[event.emoji];
          } else {
            target.reactions[event.emoji] = current;
          }
          scheduleSave(store);
          broadcast({ type: 'message:updated', message: publicMessage(target) });
          break;
        }

        case 'message:pin': {
          const target = store.messages.find((m) => m.id === event.messageId && !m.deleted);
          if (!target) return;
          target.pinned = !target.pinned;
          scheduleSave(store);
          broadcast({ type: 'message:updated', message: publicMessage(target) });
          break;
        }

        case 'typing:start': {
          if (!store.rooms.some((r) => r.id === event.roomId)) return;
          let roomMap = typingByRoom.get(event.roomId);
          if (!roomMap) {
            roomMap = new Map();
            typingByRoom.set(event.roomId, roomMap);
          }
          roomMap.set(session.clientId, {
            name: session.name,
            color: session.color,
            expiresAt: Date.now() + 4000,
          });
          emitTypingUpdate(event.roomId);
          break;
        }

        case 'typing:stop': {
          clearTypingForPeer(session.clientId, event.roomId);
          break;
        }
      }
    });

    ws.on('close', () => {
      sessions.delete(session);
      if (session.joined) {
        clearTypingForPeer(session.clientId);
        broadcastPeerList();
      }
    });

    ws.on('error', () => {
      sessions.delete(session);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
        res.status(404).end();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    const addrs = getLocalIPv4Addresses();
    console.log('');
    console.log('==============================================');
    console.log('  LANline Local Chat Server is LIVE');
    console.log(`  Host access:   http://localhost:${PORT}`);
    if (addrs.length > 0) {
      addrs.forEach((a) => {
        console.log(`  LAN / Direct:  http://${a}:${PORT}`);
      });
    }
    console.log('==============================================');
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start LANline server:', err);
  process.exit(1);
});
