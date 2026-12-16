export type ItemType = 'syllabus' | 'note' | 'code' | 'lab';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserProfile {
  id: string;
  name: string;
  role: string;
  avatarType: 'icon' | 'image';
  avatarValue: string;
  color: string;
  joinedAt: string;
  isFounder?: boolean;
  hasPassword?: boolean;
  /** Used only for offline local fallback when /api/vault is unavailable */
  passwordHash?: string;
}

export interface AuthorStamp {
  userId: string;
  name: string;
  avatarType: 'icon' | 'image';
  avatarValue: string;
  color: string;
  timestamp: string;
  isFounder?: boolean;
}

export interface EditLogEntry extends AuthorStamp {
  action: 'created' | 'edited';
  summary: string;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  semester: string;
  credits: number;
  color: string;
  icon: string;
  createdBy: AuthorStamp;
}

export interface CodeBlock {
  id: string;
  filename: string;
  language: string;
  code: string;
}

export interface LabFields {
  aim: string;
  apparatus: string;
  algorithm: string;
  sampleOutput: string;
  vivaQuestions: string[];
}

export interface VaultAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  pathname: string;
  uploadedAt: string;
  /** Inline data URL fallback used only in local offline mode when /api/file is unavailable */
  localDataUrl?: string;
}

export interface VaultItem {
  id: string;
  type: ItemType;
  subjectId: string;
  semester: string;
  unit: string;
  title: string;
  summary: string;
  markdown: string;
  codeBlocks: CodeBlock[];
  attachments?: VaultAttachment[];
  labFields?: LabFields;
  tags: string[];
  isPinned: boolean;
  status?: 'not-started' | 'in-progress' | 'mastered';
  createdBy: AuthorStamp;
  lastEditedBy: AuthorStamp;
  editHistory: EditLogEntry[];
}

export interface BlackboardStroke {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
  authorName: string;
}

export interface BlackboardSnapshot {
  id: string;
  title: string;
  content: string;
  savedBy: AuthorStamp;
}

export interface LiveBlackboardState {
  title: string;
  liveNotes: string;
  strokes: BlackboardStroke[];
  snapshots?: BlackboardSnapshot[];
  lastEditedBy?: AuthorStamp;
  version?: number;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface StorageStats {
  usedBytes: number;
  limitBytes: number;
  percent: number;
}

export interface WorkspaceState {
  groupName: string;
  groupCode: string;
  members: UserProfile[];
  subjects: Subject[];
  items: VaultItem[];
  blackboard?: LiveBlackboardState;
}
