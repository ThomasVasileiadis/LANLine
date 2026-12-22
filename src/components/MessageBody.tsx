import { Check, Copy, Download, FileText, Film, Music, Paperclip } from 'lucide-react';
import { useState } from 'react';
import type { Attachment } from '../types';
import { formatFileSize, parseMessageTokens } from '../utils/chatLogic';

interface MessageBodyProps {
  text: string;
  attachments: Attachment[];
  isOwn: boolean;
  size?: 'default' | 'sm';
  onImageClick: (att: Attachment) => void;
}

function getFileIcon(mime: string) {
  if (mime.startsWith('audio/')) return Music;
  if (mime.startsWith('video/')) return Film;
  if (mime === 'application/pdf' || mime.startsWith('text/')) return FileText;
  return Paperclip;
}

function CodeBlock({ content, isOwn }: { content: string; isOwn: boolean }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className={`group/code relative my-2 overflow-hidden rounded-xl border text-left ${
        isOwn
          ? 'bg-black/25 border-white/15 text-white'
          : 'bg-shell/85 border-line text-ink'
      }`}
    >
      <div className="flex items-center justify-end px-2.5 py-1 border-b border-current/10">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
            isOwn ? 'text-white/80 hover:bg-white/15 hover:text-white' : 'text-ink-muted hover:bg-hover hover:text-ink'
          }`}
          aria-label="Copy code snippet"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[12.5px] leading-relaxed">
        <code>{content}</code>
      </pre>
    </div>
  );
}

export function MessageBody({
  text,
  attachments,
  isOwn,
  size = 'default',
  onImageClick,
}: MessageBodyProps) {
  const tokens = parseMessageTokens(text);

  return (
    <div className="space-y-2 min-w-0">
      {tokens.length > 0 && (
        <div
          className={`whitespace-pre-wrap break-words leading-relaxed ${
            size === 'sm' ? 'text-[13.5px]' : 'text-[14.5px]'
          }`}
        >
          {tokens.map((tok, i) => {
            if (tok.type === 'codeblock') {
              return <CodeBlock key={i} content={tok.content} isOwn={isOwn} />;
            }
            if (tok.type === 'code') {
              return (
                <code
                  key={i}
                  className={`rounded-md px-1.5 py-0.5 font-mono ${
                    size === 'sm' ? 'text-[11.5px]' : 'text-[12.5px]'
                  } ${
                    isOwn ? 'bg-white/20 text-white' : 'bg-hover text-ink border border-line/60'
                  }`}
                >
                  {tok.content}
                </code>
              );
            }
            if (tok.type === 'bold') {
              return (
                <strong key={i} className="font-semibold">
                  {tok.content}
                </strong>
              );
            }
            if (tok.type === 'italic') {
              return (
                <em key={i} className="italic">
                  {tok.content}
                </em>
              );
            }
            if (tok.type === 'link' && tok.href) {
              return (
                <a
                  key={i}
                  href={tok.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`underline decoration-1 underline-offset-2 transition-opacity hover:opacity-80 ${
                    isOwn ? 'text-white' : 'text-accent'
                  }`}
                >
                  {tok.content}
                </a>
              );
            }
            return <span key={i}>{tok.content}</span>;
          })}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-col gap-2 pt-0.5">
          {attachments.map((att) => {
            if (att.isImage) {
              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onImageClick(att)}
                  className="group relative overflow-hidden rounded-xl border border-line/70 bg-shell text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-w-sm"
                  aria-label={`View image ${att.name}`}
                >
                  <img
                    src={att.url}
                    alt={att.name}
                    loading="lazy"
                    className="max-h-64 w-auto object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] bg-black/60 backdrop-blur-md text-white">
                    <span className="truncate font-medium">{att.name}</span>
                    <span className="font-mono tabular-nums shrink-0 opacity-85">
                      {formatFileSize(att.size)}
                    </span>
                  </div>
                </button>
              );
            }

            const Icon = getFileIcon(att.mimeType);
            return (
              <a
                key={att.id}
                href={`${att.url}?download=1`}
                download={att.name}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors max-w-xs border ${
                  isOwn
                    ? 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                    : 'bg-elevated/80 hover:bg-hover border-line text-ink'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    isOwn ? 'bg-white/20 text-white' : 'bg-accent-soft text-accent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium leading-tight">{att.name}</p>
                  <p
                    className={`font-mono tabular-nums text-[11px] mt-0.5 ${
                      isOwn ? 'text-white/80' : 'text-ink-muted'
                    }`}
                  >
                    {formatFileSize(att.size)}
                  </p>
                </div>
                <Download className="h-4 w-4 shrink-0 opacity-75" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
