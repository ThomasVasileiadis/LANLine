import { ArrowUp, FileText, Loader2, Paperclip, Smile, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Attachment, ChatMessage } from '../types';
import { QUICK_REACTIONS, formatFileSize } from '../utils/chatLogic';

interface ComposerProps {
  roomName: string;
  replyTo: ChatMessage | null;
  pendingAttachments: Attachment[];
  uploadingCount: number;
  uploadError: string | null;
  onClearReply: () => void;
  onRemoveAttachment: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onDismissUploadError: () => void;
  onSend: (text: string) => void;
  onTyping: () => void;
}

export function Composer({
  roomName,
  replyTo,
  pendingAttachments,
  uploadingCount,
  uploadError,
  onClearReply,
  onRemoveAttachment,
  onUploadFiles,
  onDismissUploadError,
  onSend,
  onTyping,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const emojiRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text]);

  useEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    if (!showEmoji) return;
    const onOutside = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setShowEmoji(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [showEmoji]);

  const canSend = (text.trim().length > 0 || pendingAttachments.length > 0) && uploadingCount === 0;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  return (
    <div className="shrink-0 px-3 sm:px-5 pb-3.5 pt-1">
      <div className="mx-auto max-w-4xl">
        {uploadError && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={onDismissUploadError}
              className="rounded p-0.5 hover:bg-red-500/20"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {replyTo && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-elevated/85 backdrop-blur-md border border-line px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-ink">Replying to {replyTo.authorName}</span>
              <p className="truncate text-ink-muted mt-0.5">
                {replyTo.text || replyTo.attachments[0]?.name || 'Message'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearReply}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink"
              aria-label="Cancel reply"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {(pendingAttachments.length > 0 || uploadingCount > 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-xl border border-line bg-elevated/85 px-2.5 py-1.5 text-xs"
              >
                {att.isImage ? (
                  <img src={att.url} alt={att.name} className="h-7 w-7 rounded object-cover" />
                ) : (
                  <FileText className="h-4 w-4 text-accent shrink-0" />
                )}
                <div className="max-w-[140px]">
                  <p className="truncate font-medium text-ink">{att.name}</p>
                  <p className="font-mono tabular-nums text-[10px] text-ink-muted">
                    {formatFileSize(att.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="ml-1 flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {uploadingCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border border-line bg-elevated/85 px-3 py-2 text-xs text-ink-secondary">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>Uploading {uploadingCount}…</span>
              </div>
            )}
          </div>
        )}

        {/* Floating island composer */}
        <div className="relative flex items-end gap-1.5 rounded-2xl border border-line-strong bg-elevated/85 backdrop-blur-2xl p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] focus-within:border-accent/60 focus-within:ring-3 focus-within:ring-accent/15 transition-all">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.csv,.json,.zip,.mp3,.wav,.mp4,.webm"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            aria-label="Attach file"
            title="Attach file (max 5 MB)"
          >
            <Paperclip className="h-4.5 w-4.5" />
          </button>

          <div className="relative shrink-0" ref={emojiRef}>
            <button
              type="button"
              onClick={() => setShowEmoji((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-hover hover:text-ink transition-colors"
              aria-label="Insert emoji"
              title="Emoji"
            >
              <Smile className="h-4.5 w-4.5" />
            </button>

            {showEmoji && (
              <div className="absolute bottom-full left-0 mb-2.5 z-30 grid grid-cols-4 gap-1 rounded-2xl border border-line-strong bg-elevated/95 backdrop-blur-xl p-1.5 shadow-2xl animate-modal-enter w-[176px]">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setText((prev) => `${prev}${emoji}`);
                      setShowEmoji(false);
                      textareaRef.current?.focus();
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-hover transition-transform hover:scale-110"
                    aria-label={`Insert ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              onTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            onPaste={(e) => {
              const items = e.clipboardData?.files;
              if (items && items.length > 0) {
                e.preventDefault();
                onUploadFiles(items);
              }
            }}
            rows={1}
            placeholder={`Message #${roomName}`}
            aria-label={`Message #${roomName}`}
            className="max-h-36 min-h-[40px] flex-1 resize-none bg-transparent py-2.5 px-1 text-[14.5px] leading-snug text-ink placeholder:text-ink-muted focus:outline-none"
          />

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-[0_4px_12px_rgba(37,99,235,0.35)] transition-all hover:from-blue-400 hover:to-blue-600 disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed active:scale-95"
          >
            <ArrowUp className="h-5 w-5 stroke-[2.4]" />
          </button>
        </div>
      </div>
    </div>
  );
}
