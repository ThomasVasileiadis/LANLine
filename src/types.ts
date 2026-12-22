export interface Room {
  id: string;
  name: string;
  topic: string;
  createdAt: number;
  createdBy: string;
  isDefault?: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  isImage: boolean;
}

export interface ReactionMap {
  [emoji: string]: string[]; // list of peer clientIds who reacted
}

export interface MessageReplyRef {
  id: string;
  authorName: string;
  authorColor: string;
  textPreview: string;
}

export type MessageStatus = 'queued' | 'sent' | 'synced';

export interface ChatMessage {
  id: string;
  clientMsgId: string;
  roomId: string;
  authorId: string; // public peer clientId
  authorName: string;
  authorColor: string;
  authorIsHost?: boolean;
  text: string;
  attachments: Attachment[];
  replyTo?: MessageReplyRef;
  reactions: ReactionMap;
  pinned: boolean;
  isSystem?: boolean;
  createdAt: number;
  editedAt?: number;
  deleted?: boolean;
  status?: MessageStatus; // client-side delivery state
}

export interface Peer {
  clientId: string;
  name: string;
  color: string;
  deviceLabel: string;
  connectedAt: number;
  lastActiveAt: number;
  activeRoomId: string;
  connections: number;
  isHost?: boolean;
  remoteIp?: string;
}

export interface HubConfig {
  name: string;
  allowGuestChannels: boolean;
}

export interface NetworkInfo {
  hostname: string;
  port: number;
  addresses: string[];
  primaryUrl: string;
  qrSvg?: string;
  uptimeSeconds: number;
  connectedPeers: number;
  offlineReady: boolean;
  hub: HubConfig;
  viewerIp: string;
  isHost: boolean;
}

export interface UserProfile {
  clientId: string;
  clientToken: string;
  name: string;
  color: string;
  deviceLabel: string;
}

export type ConnectionState = 'connecting' | 'connected' | 'offline' | 'reconnecting';

export interface OutboxItem {
  clientMsgId: string;
  roomId: string;
  text: string;
  attachments: Attachment[];
  replyToId?: string;
  createdAt: number;
}

// Client -> Server WebSocket Events
export type ClientEvent =
  | { type: 'peer:join'; clientId: string; clientToken: string; name: string; color: string; deviceLabel: string; activeRoomId: string }
  | { type: 'peer:update'; name: string; color: string; activeRoomId?: string }
  | { type: 'room:select'; roomId: string }
  | { type: 'room:create'; name: string; topic: string }
  | { type: 'room:clear'; roomId: string }
  | { type: 'host:update'; name: string; allowGuestChannels: boolean }
  | { type: 'host:kick'; targetClientId: string }
  | { type: 'message:send'; clientMsgId: string; roomId: string; text: string; attachments: Attachment[]; replyToId?: string }
  | { type: 'message:edit'; messageId: string; text: string }
  | { type: 'message:delete'; messageId: string }
  | { type: 'message:react'; messageId: string; emoji: string }
  | { type: 'message:pin'; messageId: string }
  | { type: 'typing:start'; roomId: string }
  | { type: 'typing:stop'; roomId: string }
  | { type: 'ping' };

// Server -> Client WebSocket Events
export type ServerEvent =
  | {
      type: 'init';
      rooms: Room[];
      messages: ChatMessage[];
      peers: Peer[];
      selfClientId: string;
      selfIsHost: boolean;
      hub: HubConfig;
      serverTime: number;
    }
  | { type: 'peer:list'; peers: Peer[] }
  | { type: 'hub:updated'; hub: HubConfig }
  | { type: 'room:created'; room: Room }
  | { type: 'room:cleared'; roomId: string; systemMessage: ChatMessage }
  | { type: 'message:created'; message: ChatMessage }
  | { type: 'message:updated'; message: ChatMessage }
  | { type: 'message:deleted'; messageId: string; roomId: string }
  | { type: 'typing:update'; roomId: string; typingPeers: Array<{ clientId: string; name: string; color: string }> }
  | { type: 'kicked'; reason: string }
  | { type: 'error'; message: string; clientMsgId?: string }
  | { type: 'pong'; serverTime: number };
