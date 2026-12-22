import type { ChatMessage, OutboxItem, Room, UserProfile } from '../types';

export const PROFILE_COLORS = [
  '#2563EB',
  '#0D9488',
  '#7C3AED',
  '#DB2777',
  '#D97706',
  '#059669',
  '#DC2626',
  '#4F46E5',
];

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '🔥', '✅', '🚀'];

/**
 * Idempotent insertion or reconciliation of a message by id or clientMsgId.
 * Prevents duplicates during reconnects, retries, and optimistic updates.
 */
export function upsertMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const byIdIdx = list.findIndex((m) => m.id === incoming.id);
  if (byIdIdx >= 0) {
    const next = list.slice();
    next[byIdIdx] = { ...incoming };
    return sortMessages(next);
  }

  const byClientIdIdx = list.findIndex(
    (m) => incoming.clientMsgId && m.clientMsgId === incoming.clientMsgId
  );
  if (byClientIdIdx >= 0) {
    const next = list.slice();
    next[byClientIdIdx] = { ...incoming };
    return sortMessages(next);
  }

  return sortMessages([...list, incoming]);
}

export function sortMessages(list: ChatMessage[]): ChatMessage[] {
  return [...list].sort((a, b) => a.createdAt - b.createdAt);
}

export function removeMessageById(list: ChatMessage[], messageId: string): ChatMessage[] {
  return list.filter((m) => m.id !== messageId);
}

/**
 * Merge server messages with any unsynced local queued outbox messages
 * so offline messages stay visible and never duplicate once confirmed.
 */
export function reconcileWithOutbox(
  serverMessages: ChatMessage[],
  outbox: OutboxItem[],
  profile: UserProfile
): ChatMessage[] {
  let merged = [...serverMessages];
  const serverClientIds = new Set(serverMessages.map((m) => m.clientMsgId));

  for (const item of outbox) {
    if (serverClientIds.has(item.clientMsgId)) continue;
    const optimistic: ChatMessage = {
      id: `local-${item.clientMsgId}`,
      clientMsgId: item.clientMsgId,
      roomId: item.roomId,
      authorId: profile.clientId,
      authorName: profile.name,
      authorColor: profile.color,
      text: item.text,
      attachments: item.attachments,
      reactions: {},
      pinned: false,
      createdAt: item.createdAt,
      status: 'queued',
    };
    merged = upsertMessage(merged, optimistic);
  }

  return sortMessages(merged);
}

export interface TimelineEntry {
  kind: 'date' | 'message';
  key: string;
  dateLabel?: string;
  message?: ChatMessage;
  groupedWithPrev?: boolean;
  isLastInGroup?: boolean;
}

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export function formatDayLabel(timestamp: number, now: number = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);

  if (isSameCalendarDay(date, today)) return 'Today';
  if (isSameCalendarDay(date, yesterday)) return 'Yesterday';

  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
  });
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Group consecutive messages by sender within a 5-minute window and insert
 * day separator rows whenever the calendar date changes.
 */
export function buildTimeline(messages: ChatMessage[], now: number = Date.now()): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  let prevDay: Date | null = null;
  let prevMsg: ChatMessage | null = null;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const msgDate = new Date(msg.createdAt);

    if (!prevDay || !isSameCalendarDay(prevDay, msgDate)) {
      entries.push({
        kind: 'date',
        key: `date-${msgDate.getFullYear()}-${msgDate.getMonth()}-${msgDate.getDate()}`,
        dateLabel: formatDayLabel(msg.createdAt, now),
      });
      prevDay = msgDate;
      prevMsg = null;
    }

    const sameSender =
      prevMsg !== null &&
      !msg.isSystem &&
      !prevMsg.isSystem &&
      !msg.replyTo &&
      prevMsg.authorId === msg.authorId &&
      msg.createdAt - prevMsg.createdAt <= GROUP_WINDOW_MS;

    const nextMsg = messages[i + 1];
    const nextSameGroup =
      nextMsg !== undefined &&
      !msg.isSystem &&
      !nextMsg.isSystem &&
      !nextMsg.replyTo &&
      nextMsg.authorId === msg.authorId &&
      isSameCalendarDay(msgDate, new Date(nextMsg.createdAt)) &&
      nextMsg.createdAt - msg.createdAt <= GROUP_WINDOW_MS;

    entries.push({
      kind: 'message',
      key: msg.clientMsgId || msg.id,
      message: msg,
      groupedWithPrev: sameSender,
      isLastInGroup: !nextSameGroup,
    });

    prevMsg = msg;
  }

  return entries;
}

export function sanitizeChannelSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
}

export function filterRooms(rooms: Room[], query: string): Room[] {
  const q = query.trim().toLowerCase();
  if (!q) return rooms;
  return rooms.filter(
    (r) => r.name.toLowerCase().includes(q) || r.topic.toLowerCase().includes(q)
  );
}

export function filterMessagesByQuery(messages: ChatMessage[], query: string): ChatMessage[] {
  const q = query.trim().toLowerCase();
  if (!q) return messages;
  return messages.filter(
    (m) =>
      m.text.toLowerCase().includes(q) ||
      m.authorName.toLowerCase().includes(q) ||
      m.attachments.some((a) => a.name.toLowerCase().includes(q))
  );
}

export interface TextToken {
  type: 'text' | 'bold' | 'italic' | 'code' | 'codeblock' | 'link';
  content: string;
  href?: string;
}

/**
 * Validate URL strings safely: allow only http: and https: protocols
 * to block javascript:, data:, vbscript:, etc.
 */
export function getSafeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parse lightweight message markdown into safe render tokens (zero innerHTML).
 */
export function parseMessageTokens(input: string): TextToken[] {
  const tokens: TextToken[] = [];
  if (!input) return tokens;

  const codeBlockRegex = /```([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  let afterCodeBlock = false;

  while ((match = codeBlockRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      let segment = input.slice(lastIndex, match.index);
      if (afterCodeBlock) segment = segment.replace(/^\r?\n/, '');
      segment = segment.replace(/\r?\n$/, '');
      if (segment) {
        tokens.push(...parseInlineTokens(segment));
      }
    }
    tokens.push({ type: 'codeblock', content: match[1].replace(/^\n+|\n+$/g, '') });
    lastIndex = codeBlockRegex.lastIndex;
    afterCodeBlock = true;
  }

  if (lastIndex < input.length) {
    let segment = input.slice(lastIndex);
    if (afterCodeBlock) segment = segment.replace(/^\r?\n/, '');
    if (segment) {
      tokens.push(...parseInlineTokens(segment));
    }
  }

  return tokens;
}

function parseInlineTokens(segment: string): TextToken[] {
  const result: TextToken[] = [];
  const inlineRegex = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>()]+)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = inlineRegex.exec(segment)) !== null) {
    if (m.index > lastIdx) {
      result.push({ type: 'text', content: segment.slice(lastIdx, m.index) });
    }
    const raw = m[0];
    if (raw.startsWith('`') && raw.endsWith('`')) {
      result.push({ type: 'code', content: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      result.push({ type: 'bold', content: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      result.push({ type: 'italic', content: raw.slice(1, -1) });
    } else if (raw.startsWith('http://') || raw.startsWith('https://')) {
      // Trim trailing punctuation commonly adjacent to prose URLs
      const cleaned = raw.replace(/[.,;:!?]+$/, '');
      const trailing = raw.slice(cleaned.length);
      const safe = getSafeExternalUrl(cleaned);
      if (safe) {
        result.push({ type: 'link', content: cleaned, href: safe });
      } else {
        result.push({ type: 'text', content: cleaned });
      }
      if (trailing) {
        result.push({ type: 'text', content: trailing });
      }
    } else {
      result.push({ type: 'text', content: raw });
    }
    lastIdx = inlineRegex.lastIndex;
  }

  if (lastIdx < segment.length) {
    result.push({ type: 'text', content: segment.slice(lastIdx) });
  }

  return result;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const alphaParts = parts.filter((p) => /[a-zA-Z]/.test(p));
  const target = alphaParts.length > 0 ? alphaParts : parts;
  if (target.length === 1) return target[0].slice(0, 2).toUpperCase();
  return (target[0][0] + target[1][0]).toUpperCase();
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Browser';
}

export function generateRandomGuestName(): string {
  const adjectives = ['Swift', 'Calm', 'Bright', 'Clever', 'Keen', 'Solar', 'Crisp', 'North'];
  const nouns = ['Fox', 'Pine', 'Hawk', 'Wave', 'Oak', 'Comet', 'Reed', 'Spark'];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${adj} ${noun} ${num}`;
}

export function generateClientId(prefix: string = 'peer'): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex}`;
}
