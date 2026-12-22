import { Check, Copy, Download, Terminal, Wifi, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Attachment, NetworkInfo, UserProfile } from '../types';
import { PROFILE_COLORS, formatFileSize, sanitizeChannelSlug } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface ShareLanModalProps {
  activeRoomId: string;
  onClose: () => void;
}

export function ShareLanModal({ activeRoomId, onClose }: ShareLanModalProps) {
  const [info, setInfo] = useState<NetworkInfo | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/network-info')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load network info'))))
      .then((data: NetworkInfo) => setInfo(data))
      .catch(() => setError('Could not read local network addresses while disconnected.'));
  }, []);

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  };

  const hostCmd = 'npm run build && npm start';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-backdrop-enter"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Direct IP Server Access"
        className="w-full max-w-md rounded-2xl border border-line-strong bg-elevated p-6 shadow-2xl animate-modal-enter max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Direct IP Invite</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Anyone on your Wi-Fi or hotspot can open your IP below to join right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <p className="mt-4 rounded-xl border border-line bg-shell/60 p-3 text-sm text-ink-secondary">
            {error}
          </p>
        ) : !info ? (
          <div className="mt-6 flex items-center justify-center py-8 text-sm text-ink-muted">
            Detecting local IP addresses…
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {info.qrSvg && (
              <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-4">
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(info.qrSvg)}`}
                  alt={`QR code for ${info.primaryUrl}`}
                  className="h-40 w-40"
                />
                <span className="mt-2 text-xs font-medium text-slate-700">
                  Scan on phone camera to connect directly
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Open in any browser on your LAN</span>
                <span className="inline-flex items-center gap-1">
                  <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                  {info.connectedPeers} live
                </span>
              </div>

              {(info.addresses.length > 0
                ? info.addresses.map((addr) => `http://${addr}:${info.port}`)
                : [info.primaryUrl]
              ).map((url) => {
                const roomUrl = activeRoomId && activeRoomId !== 'general'
                  ? `${url}/?room=${encodeURIComponent(activeRoomId)}`
                  : url;
                return (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-shell/75 px-3 py-2.5"
                  >
                    <code className="truncate font-mono text-xs text-ink">{roomUrl}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(roomUrl, url)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-elevated border border-line-strong px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-hover transition-colors"
                    >
                      {copiedKey === url ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {info.isHost && (
              <div className="rounded-xl border border-line bg-shell/55 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <Terminal className="h-3.5 w-3.5 text-accent" />
                    Host on your own computer
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(hostCmd, 'cmd')}
                    className="text-[11px] font-medium text-accent hover:underline"
                  >
                    {copiedKey === 'cmd' ? 'Copied' : 'Copy command'}
                  </button>
                </div>
                <code className="block rounded-lg bg-elevated px-2.5 py-1.5 font-mono text-[11.5px] text-ink-secondary border border-line">
                  {hostCmd}
                </code>
                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Binds to <span className="font-mono">0.0.0.0:{info.port}</span> automatically. Allow port {info.port} in your firewall if guests cannot reach your IP.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-ink-muted pt-1">
              <span>Hub: <span className="text-ink-secondary font-medium">{info.hub.name}</span></span>
              <span>Host: <span className="font-mono text-ink-secondary">{info.hostname}</span></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface CreateChannelModalProps {
  onClose: () => void;
  onCreate: (name: string, topic: string) => void;
}

export function CreateChannelModal({ onClose, onCreate }: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [error, setError] = useState<string | null>(null);

  const slugPreview = sanitizeChannelSlug(name);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (slugPreview.length < 2) {
      setError('Channel name must contain at least 2 letters or numbers.');
      return;
    }
    onCreate(slugPreview, topic.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-backdrop-enter"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Create Channel"
        className="w-full max-w-md rounded-2xl border border-line-strong bg-elevated p-6 shadow-2xl animate-modal-enter"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Create a channel</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Add a dedicated room for everyone connected to your IP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="channel-name-input" className="block text-xs font-semibold text-ink mb-1.5">
              Channel name
            </label>
            <div className="flex items-center rounded-xl border border-line-strong bg-shell/75 px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
              <span className="text-ink-muted font-semibold mr-1">#</span>
              <input
                id="channel-name-input"
                type="text"
                autoFocus
                maxLength={36}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="field-ops"
                className="h-10 w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
            </div>
            {name && slugPreview && (
              <p className="mt-1.5 text-xs text-ink-muted">
                Will be created as <span className="font-mono text-ink-secondary">#{slugPreview}</span>
              </p>
            )}
            {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
          </div>

          <div>
            <label htmlFor="channel-topic-input" className="block text-xs font-semibold text-ink mb-1.5">
              Topic (optional)
            </label>
            <input
              id="channel-topic-input"
              type="text"
              maxLength={120}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What is this group chat about?"
              className="h-10 w-full rounded-xl border border-line-strong bg-shell/75 px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-hover transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-blue-400 hover:to-blue-600 transition-all shadow-sm"
          >
            Create channel
          </button>
        </div>
      </form>
    </div>
  );
}

interface ProfileModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (name: string, color: string) => void;
}

export function ProfileModal({ profile, onClose, onSave }: ProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState(profile.color);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Display name cannot be empty.');
      return;
    }
    onSave(trimmed, color);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-backdrop-enter"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Edit Profile"
        className="w-full max-w-sm rounded-2xl border border-line-strong bg-elevated p-6 shadow-2xl animate-modal-enter"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Your profile</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <Avatar name={name || profile.name} color={color} size="lg" />
          <p className="mt-2 text-xs text-ink-muted">{profile.deviceLabel} · saved locally</p>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="profile-name-input" className="block text-xs font-semibold text-ink mb-1.5">
              Display name
            </label>
            <input
              id="profile-name-input"
              type="text"
              autoFocus
              maxLength={32}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="h-10 w-full rounded-xl border border-line-strong bg-shell/75 px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
          </div>

          <div>
            <span className="block text-xs font-semibold text-ink mb-2">Avatar color</span>
            <div className="flex flex-wrap gap-2">
              {PROFILE_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    color === swatch ? 'ring-2 ring-offset-2 ring-accent scale-110 ring-offset-elevated' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select color ${swatch}`}
                  aria-pressed={color === swatch}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-hover transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-blue-400 hover:to-blue-600 transition-all shadow-sm"
          >
            Save profile
          </button>
        </div>
      </form>
    </div>
  );
}

interface ImageLightboxProps {
  attachment: Attachment;
  onClose: () => void;
}

export function ImageLightbox({ attachment, onClose }: ImageLightboxProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 backdrop-blur-md p-4 animate-backdrop-enter"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={attachment.name}
    >
      <div className="mb-3 flex w-full max-w-4xl items-center justify-between gap-4 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{attachment.name}</p>
          <p className="font-mono tabular-nums text-xs text-white/70">{formatFileSize(attachment.size)}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={`${attachment.url}?download=1`}
            download={attachment.name}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </a>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 transition-colors"
            aria-label="Close image preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <img
        src={attachment.url}
        alt={attachment.name}
        className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
      />
    </div>
  );
}
