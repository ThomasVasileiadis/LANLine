import {
  Check,
  Copy,
  Download,
  Hash,
  Laptop,
  Lock,
  Moon,
  Plus,
  QrCode,
  Search,
  Settings2,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type {
  ConnectionState,
  HubConfig,
  NetworkInfo,
  Peer,
  Room,
  UserProfile,
} from '../types';
import { filterRooms } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface SidebarProps {
  profile: UserProfile;
  hub: HubConfig;
  selfIsHost: boolean;
  networkInfo: NetworkInfo | null;
  rooms: Room[];
  activeRoomId: string;
  unreadCounts: Record<string, number>;
  peers: Peer[];
  connectionState: ConnectionState;
  queuedCount: number;
  isDark: boolean;
  soundEnabled: boolean;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateRoom: () => void;
  onOpenProfile: () => void;
  onOpenShareLan: () => void;
  onOpenCommandPalette: () => void;
  onCloseMobile?: () => void;
}

function getDeviceIcon(label: string) {
  if (/iPhone|iPad|Android/i.test(label)) return Smartphone;
  return Laptop;
}

export function Sidebar({
  profile,
  hub,
  selfIsHost,
  networkInfo,
  rooms,
  activeRoomId,
  unreadCounts,
  peers,
  connectionState,
  queuedCount,
  isDark,
  soundEnabled,
  onToggleTheme,
  onToggleSound,
  onSelectRoom,
  onOpenCreateRoom,
  onOpenProfile,
  onOpenShareLan,
  onOpenCommandPalette,
  onCloseMobile,
}: SidebarProps) {
  const [channelQuery, setChannelQuery] = useState('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const filteredRooms = filterRooms(rooms, channelQuery);
  const canCreateRoom = hub.allowGuestChannels || selfIsHost;
  const joinUrl = networkInfo?.primaryUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const compactUrl = joinUrl.replace(/^https?:\/\//, '');

  const copyJoinUrl = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedIp(true);
      setTimeout(() => setCopiedIp(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <aside className="flex h-full w-full flex-col glass-sidebar lg:rounded-2xl border border-line select-none overflow-hidden">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4 border-b border-line">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-[0_4px_14px_rgba(37,99,235,0.38)]">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.2 3.2c-.5.4-1.3 0-1.3-.6V16" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
              <circle cx="12" cy="10" r="1" fill="currentColor" stroke="none" />
              <circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[15px] font-bold tracking-tight text-ink leading-tight">
              {hub.name || 'LANline'}
            </span>
            <span className="block text-[10.5px] text-ink-muted leading-tight">
              {selfIsHost ? 'Hosting locally' : 'Connected guest'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            aria-label={soundEnabled ? 'Mute message chime' : 'Enable message chime'}
            title={soundEnabled ? 'Chime on' : 'Chime muted'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light theme' : 'Dark theme'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink transition-colors lg:hidden"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Direct-IP Host Beacon Card */}
      <div className="px-3 pt-3 pb-1 shrink-0">
        <div className="rounded-xl border border-line bg-elevated/55 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary truncate">
              {connectionState === 'connected' ? (
                <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              )}
              {connectionState === 'connected'
                ? 'Server live'
                : connectionState === 'connecting'
                  ? 'Connecting…'
                  : connectionState === 'reconnecting'
                    ? 'Reconnecting…'
                    : queuedCount > 0
                      ? `Offline · ${queuedCount} queued`
                      : 'Offline'}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-ink-muted shrink-0">
              {peers.length} {peers.length === 1 ? 'peer' : 'peers'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={copyJoinUrl}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-line bg-shell/70 px-2.5 py-1.5 text-left hover:bg-hover transition-colors"
              aria-label="Copy direct IP address"
              title="Click to copy join URL"
            >
              <code className="truncate font-mono text-[11px] text-ink">
                {compactUrl || 'detecting…'}
              </code>
              {copiedIp ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenShareLan}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-shell/70 text-accent hover:bg-hover transition-colors"
              aria-label="Open QR invite code"
              title="QR invite"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick switcher trigger + channel filter */}
      <div className="px-3 pt-2 pb-1.5 space-y-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-line bg-elevated/45 px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink-secondary transition-colors"
          aria-label="Open command palette"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span>Search or jump…</span>
          </span>
          <kbd className="rounded border border-line bg-shell/70 px-1.5 py-0.5 font-mono text-[10px]">
            ⌘K
          </kbd>
        </button>

        {rooms.length > 6 && (
          <input
            type="search"
            value={channelQuery}
            onChange={(e) => setChannelQuery(e.target.value)}
            placeholder="Filter channels…"
            aria-label="Filter channels"
            className="h-8 w-full rounded-lg border border-line bg-elevated/40 px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        )}
      </div>

      {/* Scrollable channels + peers */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5">
        <nav aria-label="Channels">
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
              <span>Channels</span>
              {!hub.allowGuestChannels && (
                <span title="Only host can create channels">
                  <Lock className="h-3 w-3 opacity-70" />
                </span>
              )}
            </span>
            {canCreateRoom && (
              <button
                type="button"
                onClick={onOpenCreateRoom}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                aria-label="Create new channel"
                title="Create new channel"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <ul className="space-y-0.5">
            {rooms.length === 0 && !channelQuery.trim() ? (
              <>
                {[1, 2, 3].map((idx) => (
                  <li key={idx} className="px-2.5 py-2">
                    <div className="h-5 rounded-md bg-hover/80" style={{ width: `${55 + idx * 12}%` }} />
                  </li>
                ))}
              </>
            ) : filteredRooms.length === 0 ? (
              <li className="px-2 py-2 text-xs text-ink-muted">No matching channels</li>
            ) : (
              filteredRooms.map((room) => {
                const isActive = room.id === activeRoomId;
                const unread = unreadCounts[room.id] || 0;
                return (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRoom(room.id);
                        onCloseMobile?.();
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm transition-all ${
                        isActive
                          ? 'bg-active font-semibold text-accent shadow-[inset_0_0_0_1px_rgba(59,130,246,0.22)]'
                          : 'font-medium text-ink-secondary hover:bg-hover hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Hash
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-accent' : 'text-ink-muted group-hover:text-ink-secondary'
                          }`}
                        />
                        <span className="truncate">{room.name}</span>
                      </span>
                      {unread > 0 && (
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-white bg-accent rounded-md px-1.5 py-0.5 shrink-0">
                          {unread}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </nav>

        {/* Active peers */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold text-ink-muted">On your network</span>
            <span className="font-mono tabular-nums text-[11px] text-ink-muted">
              {peers.length}
            </span>
          </div>

          <ul className="space-y-0.5">
            {peers.map((peer) => {
              const isMe = peer.clientId === profile.clientId;
              const DeviceIcon = getDeviceIcon(peer.deviceLabel);
              return (
                <li
                  key={peer.clientId}
                  className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm hover:bg-hover/60 transition-colors"
                >
                  <Avatar name={peer.name} color={peer.color} size="xs" isOnline />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink leading-tight">
                      {peer.name}
                      {isMe && <span className="font-normal text-ink-muted"> (you)</span>}
                    </p>
                    <p className="flex items-center gap-1 truncate text-[11px] text-ink-muted leading-tight">
                      <DeviceIcon className="h-3 w-3 shrink-0 opacity-75" />
                      <span>{peer.isHost ? 'Host' : peer.deviceLabel}</span>
                      {peer.connections > 1 && <span>· {peer.connections} tabs</span>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* PWA install */}
        {!isInstalled && (isInstallable || isIOS) && (
          <div className="px-1">
            <button
              type="button"
              onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
              className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-elevated/60 px-3 py-2 text-xs font-semibold text-ink hover:bg-hover transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              {isInstallable ? 'Install offline app' : 'Install on iOS'}
            </button>
          </div>
        )}
      </div>

      {/* Bottom local profile dock */}
      <div className="shrink-0 border-t border-line p-2.5">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-hover transition-colors"
          aria-label="Edit your profile"
        >
          <Avatar name={profile.name} color={profile.color} size="sm" isOnline={connectionState === 'connected'} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink leading-tight">{profile.name}</p>
            <p className="truncate text-[11px] text-ink-muted leading-tight">
              {selfIsHost ? 'Server Host' : profile.deviceLabel} · Edit profile
            </p>
          </div>
          <Settings2 className="h-4 w-4 shrink-0 text-ink-muted" />
        </button>
      </div>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-backdrop-enter">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="w-full max-w-sm rounded-2xl bg-elevated border border-line-strong p-5 shadow-2xl animate-modal-enter"
          >
            <h3 className="text-base font-semibold text-ink">Install on iPhone or iPad</h3>
            <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Scroll down and select <strong>Add to Home Screen</strong> to keep LANline ready offline.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
