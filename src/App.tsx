import {
  ChevronDown,
  Hash,
  Menu,
  PanelRight,
  Pin,
  QrCode,
  Search,
  Server,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from './components/Avatar';
import { CommandPalette } from './components/CommandPalette';
import { Composer } from './components/Composer';
import { MessageItem } from './components/MessageItem';
import {
  CreateChannelModal,
  ImageLightbox,
  ProfileModal,
  ShareLanModal,
} from './components/Modals';
import { RightDrawer, type DrawerTab } from './components/RightDrawer';
import { Sidebar } from './components/Sidebar';
import { useChatSocket } from './hooks/useChatSocket';
import type { Attachment, ChatMessage } from './types';
import { buildTimeline, filterMessagesByQuery } from './utils/chatLogic';

const STORAGE_THEME = 'lanline.theme.v2';

export default function App() {
  const {
    profile,
    hub,
    selfIsHost,
    networkInfo,
    rooms,
    messages,
    peers,
    activeRoomId,
    unreadCounts,
    typingPeers,
    connectionState,
    queuedCount,
    serverError,
    kickedReason,
    soundEnabled,
    clearError,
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
  } = useChatSocket();

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    if (saved === 'light') return false;
    return true; // Default to Obsidian Dark for modern studio feel
  });

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('host');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<Attachment | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [messageQuery, setMessageQuery] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef(0);
  const prevMsgCountRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#06080d' : '#eef1f6');
    }
  }, [isDark]);

  useEffect(() => {
    setReplyTo(null);
    setMessageQuery('');
    setSearchOpen(false);
  }, [activeRoomId]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const activeRoom = useMemo(
    () =>
      rooms.find((r) => r.id === activeRoomId) ||
      rooms[0] || {
        id: 'general',
        name: 'general',
        topic: 'Open local chat for everyone connected to your IP',
        createdAt: 0,
        createdBy: 'Host',
      },
    [rooms, activeRoomId]
  );

  const roomMessages = useMemo(
    () => messages.filter((m) => m.roomId === activeRoom.id),
    [messages, activeRoom.id]
  );

  const visibleMessages = useMemo(
    () => filterMessagesByQuery(roomMessages, messageQuery),
    [roomMessages, messageQuery]
  );

  const timeline = useMemo(() => buildTimeline(visibleMessages), [visibleMessages]);

  const pinnedMessages = useMemo(
    () => roomMessages.filter((m) => m.pinned),
    [roomMessages]
  );

  const sharedFiles = useMemo(() => {
    const collected: Array<{ attachment: Attachment; authorName: string; createdAt: number }> = [];
    for (let i = roomMessages.length - 1; i >= 0; i--) {
      const m = roomMessages[i];
      for (const att of m.attachments) {
        collected.push({ attachment: att, authorName: m.authorName, createdAt: m.createdAt });
      }
    }
    return collected;
  }, [roomMessages]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const isNewMessage = roomMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = roomMessages.length;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 200 || !isNewMessage) {
      requestAnimationFrame(() => {
        scrollToBottom(isNewMessage ? 'smooth' : 'instant');
      });
    }
  }, [roomMessages.length, activeRoom.id, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 280);
  };

  const handleJumpToMessage = useCallback((messageId: string) => {
    const target = document.getElementById(`msg-${messageId}`);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1600);
  }, []);

  const handleJumpAcrossRooms = useCallback(
    (roomId: string, messageId: string) => {
      if (roomId !== activeRoomId) {
        selectRoom(roomId);
        window.setTimeout(() => handleJumpToMessage(messageId), 160);
      } else {
        handleJumpToMessage(messageId);
      }
    },
    [activeRoomId, selectRoom, handleJumpToMessage]
  );

  const uploadFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, 4);
    if (files.length === 0) return;

    setUploadError(null);
    setUploadingCount((c) => c + files.length);

    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 5 MB local transfer limit.`);
        setUploadingCount((c) => Math.max(0, c - 1));
        continue;
      }

      try {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Read failed'));
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            dataBase64,
          }),
        });

        const data = (await res.json()) as { attachment?: Attachment; error?: string };
        if (!res.ok || !data.attachment) {
          setUploadError(data.error || `Could not upload "${file.name}".`);
        } else {
          setPendingAttachments((prev) => [...prev, data.attachment!].slice(0, 4));
        }
      } catch {
        setUploadError('File upload requires an active connection to the local host.');
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  }, []);

  const handleSend = useCallback(
    (text: string) => {
      sendMessage(text, pendingAttachments, replyTo || undefined);
      setPendingAttachments([]);
      setReplyTo(null);
      requestAnimationFrame(() => scrollToBottom('smooth'));
    },
    [sendMessage, pendingAttachments, replyTo, scrollToBottom]
  );

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void uploadFiles(e.dataTransfer.files);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setMessageQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const typingText =
    typingPeers.length === 0
      ? ''
      : typingPeers.length === 1
        ? `${typingPeers[0].name} is typing…`
        : typingPeers.length === 2
          ? `${typingPeers[0].name} and ${typingPeers[1].name} are typing…`
          : `${typingPeers[0].name} and ${typingPeers.length - 1} others are typing…`;

  const primaryUrl = networkInfo?.primaryUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const canCreateRoom = hub.allowGuestChannels || selfIsHost;

  if (kickedReason) {
    return (
      <div className="app-shell-bg flex h-dvh w-full items-center justify-center p-6 text-ink">
        <div className="w-full max-w-sm rounded-2xl border border-line-strong bg-elevated p-6 text-center shadow-2xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-ink">Disconnected by host</h1>
          <p className="mt-2 text-sm text-ink-secondary">{kickedReason}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover transition-colors"
          >
            Reconnect
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="app-shell-bg relative flex h-dvh w-full overflow-hidden text-ink lg:p-2.5 lg:gap-2.5"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Floating desktop sidebar */}
      <div className="hidden lg:flex lg:w-[276px] lg:shrink-0 h-full">
        <Sidebar
          profile={profile}
          hub={hub}
          selfIsHost={selfIsHost}
          networkInfo={networkInfo}
          rooms={rooms}
          activeRoomId={activeRoom.id}
          unreadCounts={unreadCounts}
          peers={peers}
          connectionState={connectionState}
          queuedCount={queuedCount}
          isDark={isDark}
          soundEnabled={soundEnabled}
          onToggleTheme={() => setIsDark((v) => !v)}
          onToggleSound={toggleSound}
          onSelectRoom={selectRoom}
          onOpenCreateRoom={() => setShowCreateRoomModal(true)}
          onOpenProfile={() => setShowProfileModal(true)}
          onOpenShareLan={() => setShowShareModal(true)}
          onOpenCommandPalette={() => setShowCommandPalette(true)}
        />
      </div>

      {/* Mobile slide-over sidebar drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs animate-backdrop-enter"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full w-[286px] max-w-[85vw] shadow-2xl">
            <Sidebar
              profile={profile}
              hub={hub}
              selfIsHost={selfIsHost}
              networkInfo={networkInfo}
              rooms={rooms}
              activeRoomId={activeRoom.id}
              unreadCounts={unreadCounts}
              peers={peers}
              connectionState={connectionState}
              queuedCount={queuedCount}
              isDark={isDark}
              soundEnabled={soundEnabled}
              onToggleTheme={() => setIsDark((v) => !v)}
              onToggleSound={toggleSound}
              onSelectRoom={selectRoom}
              onOpenCreateRoom={() => {
                setMobileSidebarOpen(false);
                setShowCreateRoomModal(true);
              }}
              onOpenProfile={() => {
                setMobileSidebarOpen(false);
                setShowProfileModal(true);
              }}
              onOpenShareLan={() => {
                setMobileSidebarOpen(false);
                setShowShareModal(true);
              }}
              onOpenCommandPalette={() => {
                setMobileSidebarOpen(false);
                setShowCommandPalette(true);
              }}
              onCloseMobile={() => setMobileSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main floating chat stage */}
      <main className="relative flex min-w-0 flex-1 flex-col h-full glass-pane lg:rounded-2xl border-0 lg:border border-line overflow-hidden">
        {/* Translucent top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-3 sm:px-5 border-b border-line bg-canvas/70 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink transition-colors lg:hidden"
              aria-label="Open channels menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <Hash className="h-4.5 w-4.5 shrink-0 text-accent" />
              <h1 className="truncate text-[16px] font-bold tracking-tight text-ink">
                {activeRoom.name}
              </h1>
            </div>

            {activeRoom.topic && (
              <p className="hidden md:block truncate text-xs text-ink-muted pl-2.5 border-l border-line">
                {activeRoom.topic}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Overlapping live peer avatar stack */}
            {peers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('members');
                  setRightDrawerOpen(true);
                }}
                className="hidden sm:flex items-center mr-1 rounded-full hover:opacity-90 transition-opacity"
                aria-label={`${peers.length} connected peers`}
                title="View connected peers"
              >
                <div className="flex -space-x-1.5">
                  {peers.slice(0, 4).map((peer) => (
                    <div key={peer.clientId} className="ring-2 ring-elevated rounded-full">
                      <Avatar name={peer.name} color={peer.color} size="xs" />
                    </div>
                  ))}
                </div>
                {peers.length > 4 && (
                  <span className="ml-1.5 font-mono tabular-nums text-[11px] font-medium text-ink-muted">
                    +{peers.length - 4}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                searchOpen
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-hover hover:text-ink'
              }`}
              aria-label="Search messages in channel"
              title="Filter this channel"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab('pinned');
                setRightDrawerOpen(true);
              }}
              className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                rightDrawerOpen && drawerTab === 'pinned'
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-hover hover:text-ink'
              }`}
              aria-label="View pinned messages"
              title="Pinned messages"
            >
              <Pin className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-elevated/75 px-3 text-xs font-semibold text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
              aria-label="Share local network join link and QR code"
            >
              <QrCode className="h-3.5 w-3.5 text-accent" />
              <span>Share IP</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab(selfIsHost ? 'host' : 'members');
                setRightDrawerOpen((v) => !v);
              }}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                rightDrawerOpen
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-hover hover:text-ink'
              }`}
              aria-label="Toggle channel details panel"
              aria-pressed={rightDrawerOpen}
              title={selfIsHost ? 'Hub & details' : 'Channel details'}
            >
              {selfIsHost ? <Server className="h-4 w-4" /> : <PanelRight className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Expandable in-channel search bar */}
        {searchOpen && (
          <div className="shrink-0 border-b border-line bg-sidebar/80 px-3 sm:px-5 py-2">
            <div className="mx-auto flex max-w-4xl items-center gap-2">
              <Search className="h-4 w-4 text-ink-muted shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={messageQuery}
                onChange={(e) => setMessageQuery(e.target.value)}
                placeholder={`Filter messages in #${activeRoom.name}…`}
                aria-label="Search messages"
                className="h-8 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              {messageQuery && (
                <span className="font-mono tabular-nums text-xs text-ink-muted whitespace-nowrap">
                  {visibleMessages.length} {visibleMessages.length === 1 ? 'match' : 'matches'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setMessageQuery('');
                  setSearchOpen(false);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Offline / error notice */}
        {connectionState === 'offline' && (
          <div className="shrink-0 flex items-center justify-center gap-2 bg-amber-500/12 border-b border-amber-500/25 px-4 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              Disconnected from host. Your messages are queued locally and will sync on reconnect.
            </span>
          </div>
        )}

        {serverError && (
          <div className="shrink-0 flex items-center justify-between gap-2 bg-red-500/12 border-b border-red-500/25 px-4 py-1.5 text-xs font-medium text-red-600 dark:text-red-300">
            <span>{serverError}</span>
            <button
              type="button"
              onClick={clearError}
              className="rounded p-0.5 hover:bg-red-500/20"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Message timeline */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative flex-1 overflow-y-auto py-4"
        >
          <div className="mx-auto max-w-4xl space-y-0.5">
            {timeline.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sidebar border border-line text-accent">
                  <Hash className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-ink">
                  {messageQuery ? 'No matching messages' : `Welcome to #${activeRoom.name}`}
                </h2>
                <p className="mt-1 text-sm text-ink-muted max-w-sm mx-auto">
                  {messageQuery
                    ? 'Try another keyword or clear the filter.'
                    : activeRoom.topic || 'Send the first message on your local server.'}
                </p>
              </div>
            ) : (
              timeline.map((entry) => {
                if (entry.kind === 'date') {
                  return (
                    <div
                      key={entry.key}
                      className="my-4 flex items-center gap-3 px-4 sm:px-5"
                    >
                      <div className="h-px flex-1 bg-line" />
                      <span className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                        {entry.dateLabel}
                      </span>
                      <div className="h-px flex-1 bg-line" />
                    </div>
                  );
                }

                const msg = entry.message!;
                return (
                  <MessageItem
                    key={entry.key}
                    message={msg}
                    isOwn={msg.authorId === profile.clientId}
                    selfClientId={profile.clientId}
                    selfIsHost={selfIsHost}
                    groupedWithPrev={!!entry.groupedWithPrev}
                    isHighlighted={highlightedMsgId === msg.id}
                    onReply={(target) => setReplyTo(target)}
                    onReact={toggleReaction}
                    onPin={togglePin}
                    onEdit={editMessage}
                    onDelete={deleteMessage}
                    onJumpToMessage={handleJumpToMessage}
                    onImageClick={(att) => setLightboxImage(att)}
                  />
                );
              })
            )}
          </div>
        </div>

        {/* Scroll-to-latest pill */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Scroll to latest messages"
            className="absolute bottom-24 right-5 z-20 flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-elevated/95 backdrop-blur-md px-3.5 text-xs font-medium text-ink shadow-xl hover:bg-hover transition-colors"
          >
            <ChevronDown className="h-4 w-4 text-accent" />
            <span>Latest</span>
          </button>
        )}

        {/* Live typing indicator */}
        <div className="h-5 shrink-0 px-4 sm:px-6 flex items-center">
          <div className="mx-auto w-full max-w-4xl">
            {typingText && (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent animate-typing-dot" />
                  <span className="h-1.5 w-1.5 rounded-full bg-accent animate-typing-dot [animation-delay:140ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-accent animate-typing-dot [animation-delay:280ms]" />
                </span>
                <span className="truncate">{typingText}</span>
              </div>
            )}
          </div>
        </div>

        {/* Floating composer dock */}
        <Composer
          roomName={activeRoom.name}
          replyTo={replyTo}
          pendingAttachments={pendingAttachments}
          uploadingCount={uploadingCount}
          uploadError={uploadError}
          onClearReply={() => setReplyTo(null)}
          onRemoveAttachment={(id) =>
            setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onUploadFiles={uploadFiles}
          onDismissUploadError={() => setUploadError(null)}
          onSend={handleSend}
          onTyping={notifyTyping}
        />

        {/* Drag & drop overlay */}
        {isDraggingOver && (
          <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-accent/10 backdrop-blur-sm p-6">
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-elevated/95 px-10 py-8 shadow-2xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-ink">
                Drop files to share in #{activeRoom.name}
              </p>
              <p className="text-xs text-ink-muted">
                Direct local network transfer (up to 5 MB per file)
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Right contextual panel (floating desktop / overlay mobile — single instance) */}
      {rightDrawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs animate-backdrop-enter xl:hidden"
            onClick={() => setRightDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 z-50 h-full w-[308px] max-w-[90vw] shadow-2xl xl:static xl:z-auto xl:w-[300px] xl:shrink-0 xl:shadow-none">
            <RightDrawer
              tab={drawerTab}
              onTabChange={setDrawerTab}
              roomId={activeRoom.id}
              hub={hub}
              selfIsHost={selfIsHost}
              networkInfo={networkInfo}
              peers={peers}
              selfClientId={profile.clientId}
              pinnedMessages={pinnedMessages}
              sharedFiles={sharedFiles}
              onJumpToMessage={(id) => {
                if (window.innerWidth < 1280) setRightDrawerOpen(false);
                handleJumpToMessage(id);
              }}
              onImageClick={(att) => setLightboxImage(att)}
              onUpdateHub={updateHub}
              onKickPeer={kickPeer}
              onClearRoom={clearRoom}
              onOpenShareLan={() => {
                if (window.innerWidth < 1280) setRightDrawerOpen(false);
                setShowShareModal(true);
              }}
              onClose={() => setRightDrawerOpen(false)}
            />
          </div>
        </>
      )}

      {/* Modals & Command Palette */}
      {showCommandPalette && (
        <CommandPalette
          rooms={rooms}
          messages={messages}
          primaryUrl={primaryUrl}
          isDark={isDark}
          soundEnabled={soundEnabled}
          canCreateChannel={canCreateRoom}
          onSelectRoom={selectRoom}
          onJumpToMessage={handleJumpAcrossRooms}
          onOpenShareLan={() => setShowShareModal(true)}
          onOpenCreateRoom={() => setShowCreateRoomModal(true)}
          onOpenProfile={() => setShowProfileModal(true)}
          onToggleTheme={() => setIsDark((v) => !v)}
          onToggleSound={toggleSound}
          onClose={() => setShowCommandPalette(false)}
        />
      )}
      {showShareModal && (
        <ShareLanModal activeRoomId={activeRoom.id} onClose={() => setShowShareModal(false)} />
      )}
      {showCreateRoomModal && (
        <CreateChannelModal
          onClose={() => setShowCreateRoomModal(false)}
          onCreate={(name, topic) => {
            if (createRoom(name, topic)) selectRoom(name);
          }}
        />
      )}
      {showProfileModal && (
        <ProfileModal
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onSave={updateProfile}
        />
      )}
      {lightboxImage && (
        <ImageLightbox attachment={lightboxImage} onClose={() => setLightboxImage(null)} />
      )}
    </div>
  );
}
