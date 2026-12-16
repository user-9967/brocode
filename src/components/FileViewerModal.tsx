import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { VaultAttachment } from '../types';
import { formatBytes, getAttachmentUrl } from '../services/storage';

interface FileViewerModalProps {
  attachment: VaultAttachment | null;
  passkey: string;
  onClose: () => void;
}

type ViewerMode =
  | 'pdf'
  | 'image'
  | 'video'
  | 'audio'
  | 'markdown'
  | 'csv'
  | 'text'
  | 'docx'
  | 'pptx'
  | 'xlsx'
  | 'zip'
  | 'unsupported';

const TEXT_EXTS = new Set([
  'txt', 'log', 'json', 'xml', 'yaml', 'yml', 'c', 'cpp', 'cc', 'h', 'hpp',
  'py', 'java', 'js', 'jsx', 'ts', 'tsx', 'sql', 'sh', 'html', 'css',
]);

function detectViewerMode(att: VaultAttachment): ViewerMode {
  const ext = att.name.toLowerCase().split('.').pop() ?? '';
  const mime = (att.mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime.includes('pdf')) return 'pdf';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) return 'video';
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (ext === 'md' || ext === 'markdown' || mime.includes('markdown')) return 'markdown';
  if (ext === 'csv' || mime.includes('csv')) return 'csv';
  if (ext === 'docx') return 'docx';
  if (ext === 'pptx') return 'pptx';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'zip') return 'zip';
  if (TEXT_EXTS.has(ext) || mime.startsWith('text/') || mime.includes('json')) return 'text';
  return 'unsupported';
}

interface ZipEntry {
  name: string;
  size: number;
  method: number;
  compressed: Uint8Array;
}

function readZipCentralDirectory(buf: ArrayBuffer): ZipEntry[] {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const decoder = new TextDecoder();

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return [];

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries: ZipEntry[] = [];
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries && ptr + 46 <= bytes.length; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const uncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));

    if (localOffset + 30 <= bytes.length && view.getUint32(localOffset, true) === 0x04034b50) {
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compSize);
      entries.push({ name, size: uncompSize, method, compressed });
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readZipEntryText(entry: ZipEntry): Promise<string> {
  if (entry.method === 0) {
    return new TextDecoder().decode(entry.compressed);
  }
  if (entry.method === 8 && typeof DecompressionStream !== 'undefined') {
    const copy = new Uint8Array(entry.compressed.byteLength);
    copy.set(entry.compressed);
    const stream = new Blob([copy]).stream().pipeThrough(
      new DecompressionStream('deflate-raw')
    );
    return await new Response(stream).text();
  }
  return '';
}

function extractXmlTextByParagraph(xml: string, paraTag: string, textTag: string): string {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const paras = Array.from(doc.getElementsByTagName(paraTag));
  if (paras.length === 0) {
    return Array.from(doc.getElementsByTagName(textTag))
      .map((n) => n.textContent ?? '')
      .join(' ')
      .trim();
  }
  return paras
    .map((p) =>
      Array.from(p.getElementsByTagName(textTag))
        .map((n) => n.textContent ?? '')
        .join('')
        .trim()
    )
    .filter(Boolean)
    .join('\n\n');
}

function parseCsvRows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .slice(0, 300)
    .map((line) => {
      const cols: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cols.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    });
}

export function FileViewerModal({
  attachment,
  passkey,
  onClose,
}: FileViewerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mode: ViewerMode = attachment ? detectViewerMode(attachment) : 'unsupported';
  const needsFetch = Boolean(
    attachment &&
      (mode === 'text' ||
        mode === 'markdown' ||
        mode === 'csv' ||
        mode === 'docx' ||
        mode === 'pptx' ||
        mode === 'xlsx' ||
        mode === 'zip')
  );
  const [loading, setLoading] = useState(needsFetch);
  const [error, setError] = useState('');
  const [textContent, setTextContent] = useState('');
  const [zipEntries, setZipEntries] = useState<Array<{ name: string; size: number }>>([]);
  const [copied, setCopied] = useState(false);

  const inlineUrl = attachment ? getAttachmentUrl(attachment, passkey, false) : '';
  const downloadUrl = attachment ? getAttachmentUrl(attachment, passkey, true) : '';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (attachment && !dialog.open) dialog.showModal();
    else if (!attachment && dialog.open) dialog.close();
  }, [attachment]);

  useEffect(() => {
    if (!attachment || !needsFetch) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(inlineUrl);
        if (!res.ok) throw new Error(`Could not open file (${res.status})`);

        if (mode === 'text' || mode === 'markdown' || mode === 'csv') {
          const txt = await res.text();
          if (!cancelled) setTextContent(txt);
          return;
        }

        const buf = await res.arrayBuffer();
        const entries = readZipCentralDirectory(buf);
        if (entries.length === 0) {
          throw new Error('Could not parse archive contents.');
        }

        if (mode === 'zip') {
          if (!cancelled) {
            setZipEntries(
              entries
                .filter((e) => !e.name.endsWith('/'))
                .map((e) => ({ name: e.name, size: e.size }))
            );
          }
          return;
        }

        if (mode === 'docx') {
          const docEntry = entries.find((e) => e.name === 'word/document.xml');
          if (!docEntry) throw new Error('No document body found in DOCX.');
          const xml = await readZipEntryText(docEntry);
          const extracted = extractXmlTextByParagraph(xml, 'w:p', 'w:t');
          if (!cancelled) setTextContent(extracted || 'Empty document.');
          return;
        }

        if (mode === 'pptx') {
          const slideEntries = entries
            .filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name))
            .sort((a, b) => {
              const na = Number(a.name.match(/slide(\d+)\.xml/)?.[1] ?? 0);
              const nb = Number(b.name.match(/slide(\d+)\.xml/)?.[1] ?? 0);
              return na - nb;
            });
          const slides: string[] = [];
          for (const se of slideEntries) {
            const num = se.name.match(/slide(\d+)\.xml/)?.[1] ?? '';
            const xml = await readZipEntryText(se);
            const body = extractXmlTextByParagraph(xml, 'a:p', 'a:t');
            if (body) slides.push(`## Slide ${num}\n${body}`);
          }
          if (!cancelled) {
            setTextContent(slides.join('\n\n---\n\n') || 'No text found in slides.');
          }
          return;
        }

        if (mode === 'xlsx') {
          const sharedEntry = entries.find((e) => e.name === 'xl/sharedStrings.xml');
          const sharedStrings: string[] = [];
          if (sharedEntry) {
            const sXml = await readZipEntryText(sharedEntry);
            const sDoc = new DOMParser().parseFromString(sXml, 'text/xml');
            Array.from(sDoc.getElementsByTagName('si')).forEach((si) => {
              const t = Array.from(si.getElementsByTagName('t'))
                .map((n) => n.textContent ?? '')
                .join('');
              sharedStrings.push(t);
            });
          }
          const sheetEntry = entries.find((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name));
          if (!sheetEntry) throw new Error('No worksheet found.');
          const shXml = await readZipEntryText(sheetEntry);
          const shDoc = new DOMParser().parseFromString(shXml, 'text/xml');
          const rows = Array.from(shDoc.getElementsByTagName('row')).slice(0, 200);
          const lines = rows.map((row) =>
            Array.from(row.getElementsByTagName('c'))
              .map((cell) => {
                const tAttr = cell.getAttribute('t');
                const v = cell.getElementsByTagName('v')[0]?.textContent ?? '';
                if (tAttr === 's') return sharedStrings[Number(v)] ?? '';
                if (tAttr === 'inlineStr') {
                  return cell.getElementsByTagName('t')[0]?.textContent ?? '';
                }
                return v;
              })
              .map((val) => val.replace(/,/g, ' '))
              .join(',')
          );
          if (!cancelled) setTextContent(lines.join('\n') || 'Empty spreadsheet.');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to preview file.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachment, mode, inlineUrl, needsFetch]);

  const handleCopy = async () => {
    if (!textContent) return;
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="file-viewer-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {attachment && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-[min(96vw,1000px)] h-[90dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
        >
          {/* Top Viewer Bar */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {mode === 'image' ? (
                <ImageIcon size={15} className="text-[#38BDF8] shrink-0" />
              ) : mode === 'zip' ? (
                <FileArchive size={15} className="text-[#FF4F00] shrink-0" />
              ) : mode === 'text' ? (
                <FileCode2 size={15} className="text-[#35D07F] shrink-0" />
              ) : (
                <FileText size={15} className="text-[#38BDF8] shrink-0" />
              )}
              <h1
                id="file-viewer-title"
                className="font-mono text-xs sm:text-sm font-bold truncate"
              >
                {attachment.name}
              </h1>
              <span className="font-mono text-[10px] px-1.5 py-0.5 border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0 uppercase">
                {mode} • {formatBytes(attachment.size)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {textContent && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#35D07F]/50 text-[#35D07F] hover:bg-[#35D07F]/10 font-mono text-[11px] font-semibold cursor-pointer"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'COPIED' : 'COPY CONTENT'}
                </button>
              )}
              <a
                href={downloadUrl}
                download={attachment.name}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-subtle)] hover:border-[#FF4F00] text-[var(--text-secondary)] hover:text-[#FF4F00] font-mono text-[11px]"
              >
                <Download size={12} />
                SAVE
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close file viewer"
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* In-Site Content Stage */}
          <div className="flex-1 overflow-auto bg-[var(--bg-canvas)]">
            {loading ? (
              <div className="h-full flex items-center justify-center font-mono text-xs text-[var(--text-secondary)]">
                LOADING FILE IN BROCODE VIEWER...
              </div>
            ) : error ? (
              <div className="p-8 text-center space-y-3">
                <p className="font-mono text-xs text-[#FF4F00]">{error}</p>
                <a
                  href={downloadUrl}
                  download={attachment.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FF4F00] text-white font-mono text-xs font-bold"
                >
                  <Download size={13} /> DOWNLOAD FILE
                </a>
              </div>
            ) : mode === 'pdf' ? (
              <iframe
                src={inlineUrl}
                title={attachment.name}
                className="w-full h-full border-0 bg-white"
              />
            ) : mode === 'image' ? (
              <div className="h-full flex items-center justify-center p-4 bg-[#0d1117]">
                <img
                  src={inlineUrl}
                  alt={attachment.name}
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            ) : mode === 'video' ? (
              <div className="h-full flex items-center justify-center p-4 bg-black">
                <video src={inlineUrl} controls className="max-w-full max-h-full" />
              </div>
            ) : mode === 'audio' ? (
              <div className="h-full flex items-center justify-center p-6">
                <audio src={inlineUrl} controls className="w-full max-w-md" />
              </div>
            ) : mode === 'markdown' || mode === 'pptx' ? (
              <div className="p-5 sm:p-7 max-w-4xl mx-auto text-sm leading-relaxed space-y-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#FF4F00] [&_h3]:text-sm [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-mono [&_code]:text-xs [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:bg-[var(--bg-elevated)] [&_hr]:border-[var(--border-subtle)]">
                <Markdown>{textContent}</Markdown>
              </div>
            ) : mode === 'csv' || mode === 'xlsx' ? (
              <div className="p-4 overflow-auto">
                <table className="w-full border-collapse font-mono text-xs">
                  <tbody>
                    {parseCsvRows(textContent).map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={
                          rIdx === 0
                            ? 'bg-[var(--bg-elevated)] font-bold'
                            : 'border-t border-[var(--border-subtle)]'
                        }
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-2 border border-[var(--border-subtle)] whitespace-nowrap"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : mode === 'docx' ? (
              <div className="p-5 sm:p-7 max-w-3xl mx-auto space-y-3 text-sm leading-relaxed whitespace-pre-wrap">
                {textContent}
              </div>
            ) : mode === 'text' ? (
              <pre className="p-5 text-xs sm:text-sm font-mono bg-[#0d1117] text-slate-100 min-h-full overflow-x-auto leading-relaxed">
                <code>{textContent}</code>
              </pre>
            ) : mode === 'zip' ? (
              <div className="p-5 max-w-2xl mx-auto space-y-2">
                <div className="font-mono text-xs text-[var(--text-secondary)] mb-3">
                  ARCHIVE CONTENTS ({zipEntries.length} FILES)
                </div>
                <div className="border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                  {zipEntries.map((e, i) => (
                    <div
                      key={i}
                      className="px-3 py-2 flex items-center justify-between gap-2 font-mono text-xs bg-[var(--bg-surface)]"
                    >
                      <span className="truncate">{e.name}</span>
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                        {formatBytes(e.size)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3">
                <FileText size={32} className="text-[var(--text-muted)]" />
                <p className="text-sm text-[var(--text-secondary)]">
                  In-browser preview is not available for this binary format.
                </p>
                <a
                  href={downloadUrl}
                  download={attachment.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FF4F00] text-white font-mono text-xs font-bold"
                >
                  <Download size={13} /> DOWNLOAD TO OPEN
                </a>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </dialog>
  );
}
