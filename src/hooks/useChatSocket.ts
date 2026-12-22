import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Attachment,
  ChatMessage,
  ClientEvent,
  ConnectionState,
  HubConfig,
  NetworkInfo,
  OutboxItem,
  Peer,
  Room,
  ServerEvent,
  UserProfile,
} from '../types';
import {
  PROFILE_COLORS,
  detectDeviceLabel,
  generateClientId,
  generateRandomGuestName,
  reconcileWithOutbox,
  removeMessageById,
  upsertMessage,
} from '../utils/chatLogic';
import { playMessageChime } from '../utils/sound';

const STORAGE_PROFILE = 'lanline.profile.v1';
const STORAGE_CACHE_ROOMS = 'lanline.cache.rooms.v1';
const STORAGE_CACHE_MESSAGES = 'lanline.cache.messages.v1';
const STORAGE_OUTBOX = 'lanline.outbox.v1';
const STORAGE_LAST_ROOM = 'lanline.lastRoom.v1';
const STORAGE_SOUND = 'lanline.sound.v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function loadOrCreateProfile(): UserProfile {
  const existing = readJson<Partial<UserProfile> | null>(STORAGE_PROFILE, null);
  if (existing && existing.clientId && existing.clientToken && existing.name && existing.color) {
    return {
      clientId: existing.clientId,
      clientToken: existing.clientToken,
      name: existing.name,
      color: existing.color,
      deviceLabel: existing.deviceLabel || detectDeviceLabel(),
    };
  }
  const color = PROFILE_COLORS[Math.floor(Math.random() * PROFILE_COLORS.length)];
  const created: UserProfile = {
    clientId: generateClientId('peer'),
    clientToken: `${generateClientId('tok')}${generateClientId('sec')}`,
    name: generateRandomGuestName(),
    color,
    deviceLabel: detectDeviceLabel(),
  };
  writeJson(STORAGE_PROFILE, created);
  return created;
}

function getInitialRoomId(): string {
  try {
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom && /^[a-z0-9-]{2,36}$/i.test(urlRoom)) {
      return urlRoom.toLowerCase();
    }
  } catch {
    // Ignore
  }
  return localStorage.getItem(STORAGE_LAST_ROOM) || 'general';
}

export function useChatSocket() {
  const [profile, setProfile] = useState<UserProfile>(() => loadOrCreateProfile());
  const [rooms, setRooms] = useState<Room[]>(() => readJson<Room[]>(STORAGE_CACHE_ROOMS, []));
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const cached = readJson<ChatMessage[]>(STORAGE_CACHE_MESSAGES, []);
    const outbox = readJson<OutboxItem[]>(STORAGE_OUTBOX, []);
    return reconcileWithOutbox(cached, outbox, loadOrCreateProfile());
  });
  const [peers, setPeers] = useState<Peer[]>([]);
  const [hub, setHub] = useState<HubConfig>({ name: 'LANline Hub', allowGuestChannels: true });
  const [selfIsHost, setSelfIsHost] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string>(() => getInitialRoomId());
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [typingByRoom, setTypingByRoom] = useState<
    Record<string, Array<{ clientId: string; name: string; color: string }>>
  >({});
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [serverError, setServerError] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);
  const [queuedCount, setQueuedCount] = useState<number>(() => readJson<OutboxItem[]>(STORAGE_OUTBOX, []).length);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_SOUND);
    return saved !== '0';
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const activeRoomRef = useRef<string>(activeRoomId);
  const profileRef = useRef<UserProfile>(profile);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const kickedRef = useRef<boolean>(false);

  activeRoomRef.current = activeRoomId;
  profileRef.current = profile;
  soundEnabledRef.current = soundEnabled;

  const refreshNetworkInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/network-info');
      if (res.ok) {
        const data = (await res.json()) as NetworkInfo;
        setNetworkInfo(data);
        setSelfIsHost(Boolean(data.isHost));
        if (data.hub) setHub(data.hub);
      }
    } catch {
      // Offline or unreachable
    }
  }, []);

  useEffect(() => {
    void refreshNetworkInfo();
  }, [refreshNetworkInfo]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_SOUND, next ? '1' : '0');
      return next;
    });
  }, []);

  const persistMessagesCache = useCallback((next: ChatMessage[]) => {
    const syncedOnly = next.filter((m) => m.status !== 'queued').slice(-500);
    writeJson(STORAGE_CACHE_MESSAGES, syncedOnly);
  }, []);

  const sendRaw = useCallback((event: ClientEvent): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
      return true;
    }
    return false;
  }, []);

  const flushOutbox = useCallback(() => {
    const outbox = readJson<OutboxItem[]>(STORAGE_OUTBOX, []);
    if (outbox.length === 0) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    for (const item of outbox) {
      ws.send(
        JSON.stringify({
          type: 'message:send',
          clientMsgId: item.clientMsgId,
          roomId: item.roomId,
          text: item.text,
          attachments: item.attachments,
          replyToId: item.replyToId,
        } satisfies ClientEvent)
      );
    }
  }, []);

  const removeFromOutbox = useCallback((clientMsgId: string) => {
    const outbox = readJson<OutboxItem[]>(STORAGE_OUTBOX, []);
    const next = outbox.filter((o) => o.clientMsgId !== clientMsgId);
    if (next.length !== outbox.length) {
      writeJson(STORAGE_OUTBOX, next);
      setQueuedCount(next.length);
    }
  }, []);

  const clearError = useCallback(() => setServerError(null), []);

  useEffect(() => {
    unmountedRef.current = false;

    const connect = () => {
      if (unmountedRef.current || kickedRef.current) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      setConnectionState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnectionState('offline');
        scheduleReconnect();
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setConnectionState('connected');
        const p = profileRef.current;
        ws.send(
          JSON.stringify({
            type: 'peer:join',
            clientId: p.clientId,
            clientToken: p.clientToken,
            name: p.name,
            color: p.color,
            deviceLabel: p.deviceLabel,
            activeRoomId: activeRoomRef.current,
          } satisfies ClientEvent)
        );
      };

      ws.onmessage = (e) => {
        let event: ServerEvent;
        try {
          event = JSON.parse(e.data as string) as ServerEvent;
        } catch {
          return;
        }

        switch (event.type) {
          case 'init': {
            setRooms(event.rooms);
            writeJson(STORAGE_CACHE_ROOMS, event.rooms);
            setHub(event.hub);
            setSelfIsHost(event.selfIsHost);

            const outbox = readJson<OutboxItem[]>(STORAGE_OUTBOX, []);
            const merged = reconcileWithOutbox(event.messages, outbox, profileRef.current);
            setMessages(merged);
            persistMessagesCache(event.messages);
            setPeers(event.peers);

            const serverClientIds = new Set(event.messages.map((m) => m.clientMsgId));
            const remaining = outbox.filter((o) => !serverClientIds.has(o.clientMsgId));
            writeJson(STORAGE_OUTBOX, remaining);
            setQueuedCount(remaining.length);

            if (!event.rooms.some((r) => r.id === activeRoomRef.current) && event.rooms.length > 0) {
              const fallbackId = event.rooms[0].id;
              setActiveRoomId(fallbackId);
              localStorage.setItem(STORAGE_LAST_ROOM, fallbackId);
            }

            flushOutbox();
            void refreshNetworkInfo();
            break;
          }

          case 'hub:updated': {
            setHub(event.hub);
            break;
          }

          case 'peer:list': {
            setPeers(event.peers);
            break;
          }

          case 'room:created': {
            setRooms((prev) => {
              if (prev.some((r) => r.id === event.room.id)) return prev;
              const next = [...prev, event.room];
              writeJson(STORAGE_CACHE_ROOMS, next);
              return next;
            });
            break;
          }

          case 'room:cleared': {
            setMessages((prev) => {
              const kept = prev.filter((m) => m.roomId !== event.roomId);
              const next = upsertMessage(kept, { ...event.systemMessage, status: 'synced' });
              persistMessagesCache(next);
              return next;
            });
            break;
          }

          case 'message:created': {
            removeFromOutbox(event.message.clientMsgId);
            setMessages((prev) => {
              const next = upsertMessage(prev, { ...event.message, status: 'synced' });
              persistMessagesCache(next);
              return next;
            });

            const fromOther = event.message.authorId !== profileRef.current.clientId && !event.message.isSystem;
            if (fromOther && soundEnabledRef.current) {
              playMessageChime();
            }

            if (fromOther && event.message.roomId !== activeRoomRef.current) {
              setUnreadCounts((prev) => ({
                ...prev,
                [event.message.roomId]: (prev[event.message.roomId] || 0) + 1,
              }));
            }
            break;
          }

          case 'message:updated': {
            setMessages((prev) => {
              const next = upsertMessage(prev, { ...event.message, status: 'synced' });
              persistMessagesCache(next);
              return next;
            });
            break;
          }

          case 'message:deleted': {
            setMessages((prev) => {
              const next = removeMessageById(prev, event.messageId);
              persistMessagesCache(next);
              return next;
            });
            break;
          }

          case 'typing:update': {
            setTypingByRoom((prev) => ({
              ...prev,
              [event.roomId]: event.typingPeers.filter(
                (p) => p.clientId !== profileRef.current.clientId
              ),
            }));
            break;
          }

          case 'kicked': {
            kickedRef.current = true;
            setKickedReason(event.reason);
            setConnectionState('offline');
            break;
          }

          case 'error': {
            setServerError(event.message);
            if (event.clientMsgId) removeFromOutbox(event.clientMsgId);
            break;
          }
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current || kickedRef.current) return;
        setConnectionState(navigator.onLine ? 'reconnecting' : 'offline');
        scheduleReconnect();
      };

      ws.onerror = () => {
        // Close handles reconnect
      };
    };

    const scheduleReconnect = () => {
      if (reconnectTimerRef.current !== null || unmountedRef.current || kickedRef.current) return;
      const delay = Math.min(8000, 600 * Math.pow(1.6, reconnectAttemptRef.current));
      reconnectAttemptRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        connect();
      }, delay);
    };

    const handleOnline = () => {
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        reconnectAttemptRef.current = 0;
        connect();
      }
    };

    const handleOffline = () => {
      setConnectionState('offline');
    };

    const heartbeat = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      unmountedRef.current = true;
      window.clearInterval(heartbeat);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      wsRef.current?.close();
    };
  }, [flushOutbox, persistMessagesCache, refreshNetworkInfo, removeFromOutbox]);

  const selectRoom = useCallback(
    (roomId: string) => {
      setActiveRoomId(roomId);
      localStorage.setItem(STORAGE_LAST_ROOM, roomId);
      setUnreadCounts((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      sendRaw({ type: 'room:select', roomId });
    },
    [sendRaw]
  );

  const sendMessage = useCallback(
    (text: string, attachments: Attachment[] = [], replyTo?: ChatMessage) => {
      const trimmed = text.trim();
      if (!trimmed && attachments.length === 0) return;

      const clientMsgId = generateClientId('cmsg');
      const now = Date.now();
      const p = profileRef.current;
      const roomId = activeRoomRef.current;

      const optimistic: ChatMessage = {
        id: `local-${clientMsgId}`,
        clientMsgId,
        roomId,
        authorId: p.clientId,
        authorName: p.name,
        authorColor: p.color,
        authorIsHost: selfIsHost,
        text: trimmed,
        attachments,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              authorName: replyTo.authorName,
              authorColor: replyTo.authorColor,
              textPreview: replyTo.text
                ? replyTo.text.slice(0, 120)
                : replyTo.attachments[0]?.name || 'Message',
            }
          : undefined,
        reactions: {},
        pinned: false,
        createdAt: now,
        status: 'sent',
      };

      const delivered = sendRaw({
        type: 'message:send',
        clientMsgId,
        roomId,
        text: trimmed,
        attachments,
        replyToId: replyTo?.id,
      });

      if (!delivered) {
        optimistic.status = 'queued';
        const outbox = readJson<OutboxItem[]>(STORAGE_OUTBOX, []);
        const nextOutbox: OutboxItem[] = [
          ...outbox,
          { clientMsgId, roomId, text: trimmed, attachments, replyToId: replyTo?.id, createdAt: now },
        ];
        writeJson(STORAGE_OUTBOX, nextOutbox);
        setQueuedCount(nextOutbox.length);
      }

      setMessages((prev) => upsertMessage(prev, optimistic));

      if (isTypingRef.current) {
        isTypingRef.current = false;
        sendRaw({ type: 'typing:stop', roomId });
      }
    },
    [sendRaw, selfIsHost]
  );

  const notifyTyping = useCallback(() => {
    const roomId = activeRoomRef.current;
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      sendRaw({ type: 'typing:start', roomId });
    }
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      isTypingRef.current = false;
      sendRaw({ type: 'typing:stop', roomId });
    }, 2400);
  }, [sendRaw]);

  const editMessage = useCallback((messageId: string, text: string) => {
    sendRaw({ type: 'message:edit', messageId, text });
  }, [sendRaw]);

  const deleteMessage = useCallback((messageId: string) => {
    sendRaw({ type: 'message:delete', messageId });
  }, [sendRaw]);

  const toggleReaction = useCallback((messageId: string, emoji: string) => {
    sendRaw({ type: 'message:react', messageId, emoji });
  }, [sendRaw]);

  const togglePin = useCallback((messageId: string) => {
    sendRaw({ type: 'message:pin', messageId });
  }, [sendRaw]);

  const createRoom = useCallback((name: string, topic: string): boolean => {
    return sendRaw({ type: 'room:create', name, topic });
  }, [sendRaw]);

  const clearRoom = useCallback((roomId: string) => {
    sendRaw({ type: 'room:clear', roomId });
  }, [sendRaw]);

  const updateHub = useCallback((name: string, allowGuestChannels: boolean) => {
    sendRaw({ type: 'host:update', name, allowGuestChannels });
  }, [sendRaw]);

  const kickPeer = useCallback((targetClientId: string) => {
    sendRaw({ type: 'host:kick', targetClientId });
  }, [sendRaw]);

  const updateProfile = useCallback((name: string, color: string) => {
    const cleanedName = name.trim().slice(0, 32);
    if (!cleanedName) return;
    const next: UserProfile = { ...profileRef.current, name: cleanedName, color };
    setProfile(next);
    writeJson(STORAGE_PROFILE, next);
    sendRaw({ type: 'peer:update', name: next.name, color: next.color, activeRoomId: activeRoomRef.current });
  }, [sendRaw]);

  return {
    profile,
    rooms,
    messages,
    peers,
    hub,
    selfIsHost,
    networkInfo,
    activeRoomId,
    unreadCounts,
    typingPeers: typingByRoom[activeRoomId] || [],
    connectionState,
    queuedCount,
    serverError,
    kickedReason,
    soundEnabled,
    clearError,
    refreshNetworkInfo,
    toggleSound,
    selectRoom,
    sendMessage,
    notifyTyping,
    editMessage,
    deleteMessage,
    toggleReaction,
    togglePin,
    createRoom,
    clearRoom,
    updateHub,
    kickPeer,
    updateProfile,
  };
}
