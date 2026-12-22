import {
  Download,
  FileText,
  Pin,
  Server,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Attachment, ChatMessage, HubConfig, NetworkInfo, Peer } from '../types';
import { formatFileSize, formatTime } from '../utils/chatLogic';
import { Avatar } from './Avatar';

export type DrawerTab = 'members' | 'pinned' | 'files' | 'host';

interface RightDrawerProps {
  tab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  roomId: string;
  hub: HubConfig;
  selfIsHost: boolean;
  networkInfo: NetworkInfo | null;
  peers: Peer[];
  selfClientId: string;
  pinnedMessages: ChatMessage[];
  sharedFiles: Array<{ attachment: Attachment; authorName: string; createdAt: number }>;
  onJumpToMessage: (messageId: string) => void;
  onImageClick: (att: Attachment) => void;
  onUpdateHub: (name: string, allowGuestChannels: boolean) => void;
  onKickPeer: (targetClientId: string) => void;
  onClearRoom: (roomId: string) => void;
  onOpenShareLan: () => void;
  onClose: () => void;
}

export function RightDrawer({
  tab,
  onTabChange,
  roomId,
  hub,
  selfIsHost,
  networkInfo,
  peers,
  selfClientId,
  pinnedMessages,
  sharedFiles,
  onJumpToMessage,
  onImageClick,
  onUpdateHub,
  onKickPeer,
  onClearRoom,
  onOpenShareLan,
  onClose,
}: RightDrawerProps) {
  const [hubNameDraft, setHubNameDraft] = useState(hub.name);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setHubNameDraft(hub.name);
  }, [hub.name]);

  useEffect(() => {
    setConfirmClear(false);
  }, [roomId, tab]);

  const handleSaveHubName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = hubNameDraft.trim();
    if (!cleaned) return;
    onUpdateHub(cleaned, hub.allowGuestChannels);
  };

  return (
    <aside className="flex h-full w-full flex-col glass-panel xl:rounded-2xl border border-line overflow-hidden">
      <div className="flex h-14 shrink-0 items-center justify-between px-4 border-b border-line">
        <span className="text-sm font-semibold text-ink">Channel Details</span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          aria-label="Close channel details"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Segmented tabs */}
      <div className="shrink-0 p-2.5 border-b border-line">
        <div
          role="tablist"
          aria-label="Channel detail tabs"
          className="grid grid-cols-4 gap-1 rounded-xl bg-shell/70 border border-line p-1"
        >
          {(
            [
              { id: 'members', label: 'Peers' },
              { id: 'pinned', label: 'Pins' },
              { id: 'files', label: 'Files' },
              { id: 'host', label: 'Hub' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(item.id)}
                className={`rounded-lg px-1.5 py-1.5 text-[11.5px] font-medium whitespace-nowrap transition-all ${
                  active
                    ? 'bg-elevated text-ink shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {tab === 'members' && (
          <ul className="space-y-1">
            {peers.map((peer) => {
              const isMe = peer.clientId === selfClientId;
              const canKick = selfIsHost && !isMe && !peer.isHost;
              return (
                <li
                  key={peer.clientId}
                  className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-hover transition-colors"
                >
                  <Avatar name={peer.name} color={peer.color} size="sm" isOnline />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {peer.name}
                      {isMe && <span className="font-normal text-ink-muted"> (you)</span>}
                    </p>
                    <p className="truncate text-xs text-ink-muted">
                      {peer.isHost ? 'Host' : peer.deviceLabel} · #{peer.activeRoomId}
                    </p>
                  </div>
                  {canKick && (
                    <button
                      type="button"
                      onClick={() => onKickPeer(peer.clientId)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-red-500/15 hover:text-red-500 transition-all"
                      aria-label={`Remove ${peer.name}`}
                      title={`Remove ${peer.name}`}
                    >
                      <UserX className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {tab === 'pinned' && (
          pinnedMessages.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <Pin className="mx-auto h-6 w-6 text-ink-muted opacity-50" />
              <p className="mt-2 text-sm font-medium text-ink-secondary">No pinned messages</p>
              <p className="mt-1 text-xs text-ink-muted">
                Hover over any message and select Pin to save important notes here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {pinnedMessages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => onJumpToMessage(msg.id)}
                  className="w-full rounded-xl border border-line bg-elevated/60 p-3 text-left hover:bg-hover transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-ink truncate">{msg.authorName}</span>
                    <span className="font-mono tabular-nums text-[11px] text-ink-muted shrink-0">
                      {formatTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="line-clamp-3 text-xs leading-relaxed text-ink-secondary">
                    {msg.text || msg.attachments[0]?.name || 'Attachment'}
                  </p>
                </button>
              ))}
            </div>
          )
        )}

        {tab === 'files' && (
          sharedFiles.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <FileText className="mx-auto h-6 w-6 text-ink-muted opacity-50" />
              <p className="mt-2 text-sm font-medium text-ink-secondary">No shared files yet</p>
              <p className="mt-1 text-xs text-ink-muted">
                Drag files directly onto the chat to send them across your network.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {sharedFiles.map(({ attachment, authorName, createdAt }) =>
                attachment.isImage ? (
                  <button
                    key={attachment.id}
                    type="button"
                    onClick={() => onImageClick(attachment)}
                    className="w-full overflow-hidden rounded-xl border border-line bg-elevated/60 text-left hover:bg-hover transition-colors"
                  >
                    <img src={attachment.url} alt={attachment.name} className="h-32 w-full object-cover" />
                    <div className="px-3 py-2">
                      <p className="truncate text-xs font-medium text-ink">{attachment.name}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {authorName} · {formatFileSize(attachment.size)}
                      </p>
                    </div>
                  </button>
                ) : (
                  <a
                    key={attachment.id}
                    href={`${attachment.url}?download=1`}
                    download={attachment.name}
                    className="flex items-center gap-3 rounded-xl border border-line bg-elevated/60 p-3 hover:bg-hover transition-colors"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">{attachment.name}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {authorName} · {formatFileSize(attachment.size)} · {formatTime(createdAt)}
                      </p>
                    </div>
                    <Download className="h-4 w-4 shrink-0 text-ink-muted" />
                  </a>
                )
              )}
            </div>
          )
        )}

        {tab === 'host' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-elevated/55 p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Server className="h-4 w-4 text-accent" />
                <span>{selfIsHost ? 'You are hosting this server' : 'Connected to local host'}</span>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                Address:{' '}
                <code className="font-mono text-ink-secondary">
                  {networkInfo?.primaryUrl || 'localhost:3000'}
                </code>
              </p>
              <button
                type="button"
                onClick={onOpenShareLan}
                className="mt-1 w-full rounded-lg border border-line bg-shell/70 px-3 py-2 text-xs font-semibold text-ink hover:bg-hover transition-colors"
              >
                Open QR & IP invite
              </button>
            </div>

            {selfIsHost && (
              <>
                <form onSubmit={handleSaveHubName} className="space-y-2">
                  <label htmlFor="hub-name-field" className="block text-xs font-semibold text-ink">
                    Hub name
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="hub-name-field"
                      type="text"
                      maxLength={36}
                      value={hubNameDraft}
                      onChange={(e) => setHubNameDraft(e.target.value)}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-shell/70 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </form>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-elevated/45 p-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">Guest channels</p>
                    <p className="text-[11px] text-ink-muted">Allow guests to create rooms</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hub.allowGuestChannels}
                    onClick={() => onUpdateHub(hub.name, !hub.allowGuestChannels)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hub.allowGuestChannels ? 'bg-accent' : 'bg-line-strong'
                    }`}
                    aria-label="Allow guests to create channels"
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                        hub.allowGuestChannels ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-line">
                  <p className="text-[11px] font-semibold text-ink-muted">Channel maintenance</p>
                  <a
                    href={`/api/export/${encodeURIComponent(roomId)}`}
                    download={`lanline-${roomId}.json`}
                    className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-line bg-elevated/55 text-xs font-medium text-ink hover:bg-hover transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-ink-muted" />
                    Export #{roomId} JSON
                  </a>

                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-red-500/25 bg-red-500/10 text-xs font-medium text-red-500 hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear #{roomId} history
                    </button>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClearRoom(roomId);
                          setConfirmClear(false);
                        }}
                        className="h-9 flex-1 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
                      >
                        Confirm clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-9 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink-secondary hover:bg-hover"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {!selfIsHost && (
              <a
                href={`/api/export/${encodeURIComponent(roomId)}`}
                download={`lanline-${roomId}.json`}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-line bg-elevated/55 text-xs font-medium text-ink hover:bg-hover transition-colors"
              >
                <Download className="h-3.5 w-3.5 text-ink-muted" />
                Save #{roomId} transcript
              </a>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
