import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FolderUp, FileCode2, FileText, X, Check } from 'lucide-react';
import { createUniqueId, makeAuthorStamp, uploadVaultAttachment } from '../services/storage';
import {
  rememberSubjectName,
  suggestSubjectCode,
} from '../constants/subjectSuggestions';
import { SubjectNameInput } from './SubjectNameInput';
import type {
  CodeBlock,
  ItemType,
  Subject,
  UserProfile,
  VaultAttachment,
  VaultItem,
} from '../types';

interface ParsedFolderFile {
  name: string;
  relativePath: string;
  size: number;
  kind: 'code' | 'markdown' | 'other';
  language: string;
  content: string;
  rawFile?: File;
}

interface FolderUploadModalProps {
  open: boolean;
  passkey: string;
  subjects: Subject[];
  currentUser: UserProfile;
  onClose: () => void;
  onEnsureSubject: (draft: {
    name: string;
    code: string;
    semester: string;
    credits: number;
  }) => Subject;
  onImportItems: (items: VaultItem[]) => void;
}

const CODE_EXT_MAP: Record<string, string> = {
  c: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  py: 'python',
  java: 'java',
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  sql: 'sql',
  sh: 'bash',
  html: 'html',
  css: 'css',
  json: 'json',
};

const TEXT_EXTS = new Set(['md', 'txt', 'csv', 'log']);

function getExt(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function FolderUploadModal({
  open,
  passkey,
  subjects,
  currentUser,
  onClose,
  onEnsureSubject,
  onImportItems,
}: FolderUploadModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [folderName, setFolderName] = useState('');
  const [files, setFiles] = useState<ParsedFolderFile[]>([]);
  const [subjectName, setSubjectName] = useState(subjects[0]?.name ?? '');
  const [subjectCodeDraft, setSubjectCodeDraft] = useState(subjects[0]?.code ?? '');
  const [subjectSemDraft, setSubjectSemDraft] = useState(
    subjects[0]?.semester ?? 'Semester 3'
  );
  const [subjectCreditsDraft, setSubjectCreditsDraft] = useState(
    subjects[0]?.credits ?? 4
  );
  const [itemType, setItemType] = useState<ItemType>('code');
  const [unit, setUnit] = useState('Folder Upload');
  const [importMode, setImportMode] = useState<'single' | 'per-file'>('single');
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;

    setReading(true);
    const firstRel =
      (fileList[0] as File & { webkitRelativePath?: string }).webkitRelativePath ||
      fileList[0].name;
    const rootFolder = firstRel.includes('/') ? firstRel.split('/')[0] : 'Uploaded Folder';
    setFolderName(rootFolder);
    setUnit(rootFolder);

    const parsed: ParsedFolderFile[] = [];
    let totalChars = 0;
    const MAX_BATCH_CHARS = 2_400_000; // Stay safely under Vercel's 4.5 MB request cap
    // Cap at 40 files to keep vault snappy
    for (const f of fileList.slice(0, 40)) {
      if (totalChars >= MAX_BATCH_CHARS) break;
      const rel =
        (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (rel.includes('/node_modules/') || rel.includes('/.git/')) continue;

      const ext = getExt(f.name);
      if (CODE_EXT_MAP[ext]) {
        const text = (await f.text()).slice(0, 25000);
        totalChars += text.length;
        parsed.push({
          name: f.name,
          relativePath: rel,
          size: f.size,
          kind: 'code',
          language: CODE_EXT_MAP[ext],
          content: text,
        });
      } else if (TEXT_EXTS.has(ext)) {
        const text = (await f.text()).slice(0, 25000);
        totalChars += text.length;
        parsed.push({
          name: f.name,
          relativePath: rel,
          size: f.size,
          kind: 'markdown',
          language: 'markdown',
          content: text,
        });
      } else {
        parsed.push({
          name: f.name,
          relativePath: rel,
          size: f.size,
          kind: 'other',
          language: ext || 'file',
          content: `[Attached file: ${rel} (${Math.max(1, Math.round(f.size / 1024))} KB)]`,
          rawFile: f,
        });
      }
    }

    setFiles(parsed);
    setReading(false);
  };

  const handleConfirmImport = async () => {
    if (files.length === 0 || importing) return;
    setImporting(true);
    const cleanSubName = subjectName.trim() || subjects[0]?.name || 'General';
    const matchedSub = subjects.find(
      (s) => s.name.trim().toLowerCase() === cleanSubName.toLowerCase()
    );
    const subject =
      matchedSub ??
      onEnsureSubject({
        name: cleanSubName,
        code: subjectCodeDraft.trim().toUpperCase() || suggestSubjectCode(cleanSubName),
        semester: subjectSemDraft || 'Semester 3',
        credits: subjectCreditsDraft || 4,
      });
    rememberSubjectName(subject);
    const subjectId = subject.id;
    const stamp = makeAuthorStamp(currentUser);

    const attachmentMap = new Map<string, VaultAttachment>();
    for (const f of files) {
      if (f.kind === 'other' && f.rawFile) {
        const res = await uploadVaultAttachment(passkey, f.rawFile);
        if (res.ok && res.attachment) {
          attachmentMap.set(f.relativePath, res.attachment);
        }
      }
    }

    if (importMode === 'single') {
      const codeBlocks: CodeBlock[] = files
        .filter((f) => f.kind === 'code')
        .map((f) => ({
          id: createUniqueId('cb'),
          filename: f.relativePath,
          language: f.language,
          code: f.content,
        }));

      const attachments = Array.from(attachmentMap.values());
      const notesText = files
        .filter((f) => f.kind === 'markdown')
        .map((f) => `### ${f.relativePath}\n${f.content}`)
        .join('\n\n');

      const item: VaultItem = {
        id: createUniqueId('item'),
        type: itemType,
        subjectId,
        semester: subject?.semester ?? 'Semester 3',
        unit: unit.trim() || folderName,
        title: folderName || 'Uploaded Folder',
        summary: `Imported folder with ${files.length} file(s) (${codeBlocks.length} code, ${attachments.length} file(s)).`,
        markdown: notesText || `Imported from folder: ${folderName}`,
        codeBlocks,
        attachments,
        tags: ['Folder-Import', folderName].filter(Boolean),
        isPinned: false,
        status: 'in-progress',
        createdBy: stamp,
        lastEditedBy: stamp,
        editHistory: [
          {
            ...stamp,
            action: 'created',
            summary: `Uploaded folder "${folderName}" (${files.length} files)`,
          },
        ],
      };

      onImportItems([item]);
    } else {
      const items: VaultItem[] = files.map((f) => {
        const att = attachmentMap.get(f.relativePath);
        return {
          id: createUniqueId('item'),
          type: f.kind === 'code' ? 'code' : itemType,
          subjectId,
          semester: subject?.semester ?? 'Semester 3',
          unit: unit.trim() || folderName,
          title: f.name,
          summary: `Imported from ${f.relativePath}`,
          markdown: f.kind === 'markdown' ? f.content : '',
          codeBlocks:
            f.kind === 'code'
              ? [
                  {
                    id: createUniqueId('cb'),
                    filename: f.relativePath,
                    language: f.language,
                    code: f.content,
                  },
                ]
              : [],
          attachments: att ? [att] : [],
          tags: ['Folder-Import', folderName].filter(Boolean),
          isPinned: false,
          status: 'in-progress',
          createdBy: stamp,
          lastEditedBy: stamp,
          editHistory: [
            {
              ...stamp,
              action: 'created',
              summary: `Uploaded from folder "${folderName}"`,
            },
          ],
        };
      });
      onImportItems(items);
    }

    setImporting(false);
    setFiles([]);
    setFolderName('');
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="folder-upload-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(94vw,620px)] max-h-[88dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderUp size={16} className="text-[#FF4F00]" />
            <h1 id="folder-upload-title" className="font-mono text-sm font-bold uppercase">
              FOLDER_UPLOAD // BATCH IMPORT
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder upload"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <label className="flex flex-col items-center justify-center gap-2 p-6 border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[#FF4F00] transition-colors cursor-pointer text-center">
            <FolderUp size={28} className="text-[#FF4F00]" />
            <div className="font-mono text-xs font-bold">
              {reading
                ? 'SCANNING FOLDER...'
                : folderName
                  ? `SELECTED: ${folderName} (${files.length} FILES)`
                  : 'CLICK TO SELECT A FOLDER (CODE, NOTES, LABS)'}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Reads .cpp, .py, .java, .js, .ts, .sql, .md, .txt & catalogs other files
            </div>
            <input
              type="file"
              multiple
              onChange={handleFolderSelect}
              className="sr-only"
              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            />
          </label>

          {files.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    SUBJECT
                  </label>
                  <SubjectNameInput
                    compact
                    value={subjectName}
                    vaultSubjects={subjects}
                    placeholder="Pick or type subject..."
                    onChange={(nextVal) => {
                      setSubjectName(nextVal);
                      setSubjectCodeDraft('');
                    }}
                    onSelectSuggestion={(s) => {
                      setSubjectName(s.name);
                      setSubjectCodeDraft(s.code);
                      setSubjectSemDraft(s.semester);
                      setSubjectCreditsDraft(s.credits);
                    }}
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    ENTRY TYPE
                  </label>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value as ItemType)}
                    className="w-full px-2.5 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono uppercase"
                  >
                    <option value="code">Code</option>
                    <option value="lab">Lab Vault</option>
                    <option value="note">Note</option>
                    <option value="syllabus">Syllabus</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    UNIT / LABEL
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setImportMode('single')}
                  className={`p-2.5 border text-left font-mono text-xs cursor-pointer ${
                    importMode === 'single'
                      ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {importMode === 'single' && <Check size={12} className="text-[#FF4F00]" />}
                    1 COMBINED ENTRY
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">
                    All files grouped in one card
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('per-file')}
                  className={`p-2.5 border text-left font-mono text-xs cursor-pointer ${
                    importMode === 'per-file'
                      ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {importMode === 'per-file' && <Check size={12} className="text-[#FF4F00]" />}
                    SEPARATE ENTRIES
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">
                    One Vault card per file
                  </div>
                </button>
              </div>

              <div className="max-h-44 overflow-y-auto border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
                {files.map((f, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-2 flex items-center justify-between gap-2 font-mono text-xs"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {f.kind === 'code' ? (
                        <FileCode2 size={13} className="text-[#35D07F] shrink-0" />
                      ) : (
                        <FileText size={13} className="text-[#38BDF8] shrink-0" />
                      )}
                      <span className="truncate">{f.relativePath}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] shrink-0 uppercase">
                      {f.language}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[var(--border-subtle)] font-mono text-xs cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="button"
              disabled={files.length === 0 || importing}
              onClick={handleConfirmImport}
              className="px-4 py-2 bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-40 text-white font-mono text-xs font-bold cursor-pointer"
            >
              {importing
                ? 'UPLOADING FILES...'
                : `IMPORT ${files.length > 0 ? `(${files.length} FILES)` : ''}`}
            </button>
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
