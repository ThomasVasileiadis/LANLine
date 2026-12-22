import {
  Copy,
  Hash,
  Moon,
  Plus,
  QrCode,
  Search,
  Sun,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, Room } from '../types';
import { formatTime } from '../utils/chatLogic';

interface CommandPaletteProps {
  rooms: Room[];
  messages: ChatMessage[];
  primaryUrl: string;
  isDark: boolean;
  soundEnabled: boolean;
  canCreateChannel: boolean;
  onSelectRoom: (roomId: string) => void;
  onJumpToMessage: (roomId: string, messageId: string) => void;
  onOpenShareLan: () => void;
  onOpenCreateRoom: () => void;
  onOpenProfile: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onClose: () => void;
}

export function CommandPalette({
  rooms,
  messages,
  primaryUrl,
  isDark,
  soundEnabled,
  canCreateChannel,
  onSelectRoom,
  onJumpToMessage,
  onOpenShareLan,
  onOpenCreateRoom,
  onOpenProfile,
  onToggleTheme,
  onToggleSound,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchingRooms = useMemo(
    () =>
      !q
        ? rooms
        : rooms.filter(
            (r) => r.name.toLowerCase().includes(q) || r.topic.toLowerCase().includes(q)
          ),
    [rooms, q]
  );

  const matchingMessages = useMemo(() => {
    if (!q || q.length < 2) return [];
    return messages
      .filter(
        (m) =>
          !m.isSystem &&
          (m.text.toLowerCase().includes(q) || m.authorName.toLowerCase().includes(q))
      )
      .slice(-8)
      .reverse();
  }, [messages, q]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(primaryUrl);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        onClose();
      }, 650);
    } catch {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm p-4 pt-[12vh] animate-backdrop-enter"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line-strong bg-elevated shadow-2xl animate-modal-enter"
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-accent" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to channel, search messages, or run a command…"
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="hidden sm:inline-block rounded-md border border-line bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
            ESC
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {/* Quick Actions */}
          {!q && (
            <div>
              <p className="px-2.5 pb-1 text-[11px] font-semibold text-ink-muted">Quick actions</p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                >
                  <Copy className="h-4 w-4 text-accent" />
                  <span className="flex-1">{copied ? 'Copied join address!' : 'Copy direct IP join link'}</span>
                  <code className="font-mono text-[11px] text-ink-muted truncate max-w-[190px]">
                    {primaryUrl}
                  </code>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShareLan();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                >
                  <QrCode className="h-4 w-4 text-ink-secondary" />
                  <span className="flex-1">Show QR code & network addresses</span>
                </button>
                {canCreateChannel && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCreateRoom();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                  >
                    <Plus className="h-4 w-4 text-ink-secondary" />
                    <span className="flex-1">Create a new channel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                >
                  <UserRound className="h-4 w-4 text-ink-secondary" />
                  <span className="flex-1">Edit your display name & color</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleTheme();
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                >
                  {isDark ? <Sun className="h-4 w-4 text-ink-secondary" /> : <Moon className="h-4 w-4 text-ink-secondary" />}
                  <span className="flex-1">Switch to {isDark ? 'light' : 'dark'} theme</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleSound();
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-hover transition-colors"
                >
                  {soundEnabled ? <VolumeX className="h-4 w-4 text-ink-secondary" /> : <Volume2 className="h-4 w-4 text-ink-secondary" />}
                  <span className="flex-1">{soundEnabled ? 'Mute message chime' : 'Enable message chime'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Channels */}
          {matchingRooms.length > 0 && (
            <div>
              <p className="px-2.5 pb-1 text-[11px] font-semibold text-ink-muted">Channels</p>
              <div className="space-y-0.5">
                {matchingRooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      onSelectRoom(room.id);
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-hover transition-colors"
                  >
                    <Hash className="h-4 w-4 text-ink-muted shrink-0" />
                    <span className="font-medium text-ink">{room.name}</span>
                    <span className="truncate text-xs text-ink-muted">{room.topic}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message matches */}
          {matchingMessages.length > 0 && (
            <div>
              <p className="px-2.5 pb-1 text-[11px] font-semibold text-ink-muted">Messages</p>
              <div className="space-y-0.5">
                {matchingMessages.map((msg) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      onJumpToMessage(msg.roomId, msg.id);
                      onClose();
                    }}
                    className="flex w-full flex-col gap-0.5 rounded-xl px-2.5 py-2 text-left hover:bg-hover transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        {msg.authorName} <span className="font-normal text-ink-muted">in #{msg.roomId}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-ink-secondary">{msg.text}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {q && matchingRooms.length === 0 && matchingMessages.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">
              No channels or messages match “{query}”.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
