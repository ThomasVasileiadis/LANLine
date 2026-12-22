import {
  Check,
  CheckCheck,
  Clock,
  Pencil,
  Pin,
  Reply,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Attachment, ChatMessage } from '../types';
import { QUICK_REACTIONS, formatTime } from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { MessageBody } from './MessageBody';

interface MessageItemProps {
  message: ChatMessage;
  isOwn: boolean;
  selfClientId: string;
  selfIsHost: boolean;
  groupedWithPrev: boolean;
  isHighlighted: boolean;
  onReply: (msg: ChatMessage) => void;
  onReact: (messageId: string, emoji: string) => void;
  onPin: (messageId: string) => void;
  onEdit: (messageId: string, text: string) => void;
  onDelete: (messageId: string) => void;
  onJumpToMessage: (messageId: string) => void;
  onImageClick: (att: Attachment) => void;
}

export function MessageItem({
  message,
  isOwn,
  selfClientId,
  selfIsHost,
  groupedWithPrev,
  isHighlighted,
  onReply,
  onReact,
  onPin,
  onEdit,
  onDelete,
  onJumpToMessage,
  onImageClick,
}: MessageItemProps) {
  const [showPicker, setShowPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isEditing) {
      editInputRef.current?.focus();
      const len = editInputRef.current?.value.length || 0;
      editInputRef.current?.setSelectionRange(len, len);
    }
  }, [isEditing]);

  useEffect(() => {
    if (!showPicker) return;
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [showPicker]);

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed && message.attachments.length === 0) return;
    if (trimmed !== message.text) {
      onEdit(message.id, trimmed);
    }
    setIsEditing(false);
  };

  if (message.isSystem) {
    return (
      <div
        id={`msg-${message.id}`}
        className={`mx-auto my-3 max-w-2xl rounded-2xl border border-line bg-sidebar/70 backdrop-blur-md px-4 py-3 text-center transition-colors ${
          isHighlighted ? 'animate-highlight' : ''
        }`}
      >
        <div className="flex items-center justify-center gap-2 text-xs text-ink-muted mb-1">
          <span className="font-semibold text-ink-secondary">{message.authorName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatTime(message.createdAt)}</span>
          {message.pinned && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-accent font-medium">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            </>
          )}
        </div>
        <div className="text-ink-secondary">
          <MessageBody
            text={message.text}
            attachments={[]}
            isOwn={false}
            size="sm"
            onImageClick={onImageClick}
          />
        </div>
      </div>
    );
  }

  const reactionEntries = Object.entries(message.reactions).filter(([, ids]) => ids.length > 0);
  const canEdit = isOwn && message.status !== 'queued';
  const canDelete = (isOwn || selfIsHost) && message.status !== 'queued';

  return (
    <article
      id={`msg-${message.id}`}
      data-testid="chat-message"
      className={`group relative flex gap-2.5 px-3 sm:px-5 rounded-xl animate-msg-enter transition-colors ${
        groupedWithPrev ? 'pt-0.5 pb-0.5' : 'pt-3.5 pb-0.5'
      } ${isOwn ? 'flex-row-reverse' : 'flex-row'} ${isHighlighted ? 'animate-highlight' : ''}`}
    >
      {/* Avatar column (incoming messages only) */}
      {!isOwn && (
        <div className="w-8 sm:w-9 shrink-0 flex flex-col items-center">
          {!groupedWithPrev && (
            <Avatar name={message.authorName} color={message.authorColor} size="sm" />
          )}
        </div>
      )}

      {/* Message column */}
      <div className={`flex min-w-0 max-w-[85%] sm:max-w-[74%] flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {!groupedWithPrev && (
          <div className={`mb-1 flex items-center gap-2 text-xs ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
            <span className="font-semibold text-ink">
              {isOwn ? 'You' : message.authorName}
            </span>
            {message.authorIsHost && (
              <span className="text-[11px] font-medium text-accent">Host</span>
            )}
            <span className="font-mono tabular-nums text-[11px] text-ink-muted">
              {formatTime(message.createdAt)}
            </span>
            {message.pinned && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            )}
          </div>
        )}

        <div className="relative max-w-full">
          <div
            className={`relative rounded-[20px] px-3.5 py-2 min-w-0 transition-all ${
              isOwn
                ? 'bubble-out text-white rounded-tr-md'
                : 'bubble-in text-ink border border-line rounded-tl-md'
            } ${message.status === 'queued' ? 'opacity-75' : ''}`}
          >
            {/* Reply reference preview */}
            {message.replyTo && (
              <button
                type="button"
                onClick={() => onJumpToMessage(message.replyTo!.id)}
                className={`mb-2 flex w-full flex-col rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isOwn
                    ? 'bg-white/15 hover:bg-white/25 text-white'
                    : 'bg-elevated/75 hover:bg-elevated text-ink-secondary border border-line'
                }`}
              >
                <span className="font-semibold leading-tight truncate">
                  {message.replyTo.authorName}
                </span>
                <span className={`truncate leading-tight mt-0.5 ${isOwn ? 'text-white/80' : 'text-ink-muted'}`}>
                  {message.replyTo.textPreview}
                </span>
              </button>
            )}

            {isEditing ? (
              <div className="min-w-[220px] sm:min-w-[300px] space-y-2">
                <textarea
                  ref={editInputRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSaveEdit();
                    }
                    if (e.key === 'Escape') {
                      setDraft(message.text);
                      setIsEditing(false);
                    }
                  }}
                  rows={2}
                  aria-label="Edit message"
                  className="w-full resize-none rounded-xl bg-elevated px-2.5 py-1.5 text-sm text-ink border border-line-strong focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(message.text);
                      setIsEditing(false);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      isOwn ? 'text-white/90 hover:bg-white/15' : 'text-ink-secondary hover:bg-hover'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <MessageBody
                text={message.text}
                attachments={message.attachments}
                isOwn={isOwn}
                onImageClick={onImageClick}
              />
            )}

            {(message.editedAt || isOwn || (groupedWithPrev && message.pinned)) && !isEditing && (
              <div
                className={`mt-0.5 flex items-center justify-end gap-1.5 text-[10.5px] ${
                  isOwn ? 'text-white/80' : 'text-ink-muted'
                }`}
              >
                {groupedWithPrev && message.pinned && (
                  <Pin className="h-2.5 w-2.5" aria-label="Pinned" />
                )}
                {message.editedAt && <span>edited</span>}
                {isOwn && (
                  <span
                    className="inline-flex items-center gap-0.5"
                    title={
                      message.status === 'queued'
                        ? 'Queued offline — will send when reconnected'
                        : 'Synced across local network'
                    }
                  >
                    {message.status === 'queued' ? (
                      <>
                        <Clock className="h-3 w-3" />
                        <span>Queued</span>
                      </>
                    ) : message.status === 'sent' ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <CheckCheck className="h-3 w-3" />
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Floating frosted action toolbar with seamless hover bridge */}
          {!isEditing && message.status !== 'queued' && (
            <div
              className={`absolute z-20 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150 -top-9 sm:top-1/2 sm:-translate-y-1/2 ${
                isOwn
                  ? 'right-0 sm:right-full sm:pr-2 sm:left-auto'
                  : 'left-0 sm:left-full sm:pl-2 sm:right-auto'
              } ${showPicker ? 'opacity-100 pointer-events-auto' : ''}`}
            >
              <div className="flex items-center gap-0.5 rounded-xl border border-line-strong bg-elevated/95 backdrop-blur-xl p-0.5 shadow-lg whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setShowPicker((v) => !v)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
                  aria-label="Add reaction"
                  title="React"
                >
                  <SmilePlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onReply(message)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
                  aria-label="Reply to message"
                  title="Reply"
                >
                  <Reply className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onPin(message.id)}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                    message.pinned
                      ? 'text-accent bg-accent-soft'
                      : 'text-ink-secondary hover:bg-hover hover:text-ink'
                  }`}
                  aria-label={message.pinned ? 'Unpin message' : 'Pin message'}
                  title={message.pinned ? 'Unpin' : 'Pin'}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(message.text);
                      setIsEditing(true);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
                    aria-label="Edit message"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(message.id)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-red-500/15 hover:text-red-500 transition-colors"
                    aria-label="Delete message"
                    title={isOwn ? 'Delete' : 'Delete (Host)'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                {showPicker && (
                  <div
                    ref={pickerRef}
                    className={`absolute bottom-full mb-1.5 z-30 flex items-center gap-0.5 rounded-xl border border-line-strong bg-elevated/95 backdrop-blur-xl p-1 shadow-xl animate-modal-enter ${
                      isOwn ? 'right-0' : 'left-0'
                    }`}
                  >
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          onReact(message.id, emoji);
                          setShowPicker(false);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-hover transition-transform hover:scale-110"
                        aria-label={`React with ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowPicker(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-hover"
                      aria-label="Close reaction picker"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Reactions row */}
        {reactionEntries.length > 0 && (
          <div className={`mt-1.5 flex flex-wrap gap-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
            {reactionEntries.map(([emoji, peerIds]) => {
              const reactedByMe = peerIds.includes(selfClientId);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(message.id, emoji)}
                  className={`animate-reaction-pop inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${
                    reactedByMe
                      ? 'border-accent/45 bg-accent-soft text-accent'
                      : 'border-line bg-elevated/80 text-ink-secondary hover:bg-hover'
                  }`}
                  aria-label={`${emoji} ${peerIds.length} reaction${peerIds.length === 1 ? '' : 's'}`}
                  aria-pressed={reactedByMe}
                >
                  <span>{emoji}</span>
                  <span className="font-mono tabular-nums text-[11px]">{peerIds.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
