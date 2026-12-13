import {
  Atom,
  Binary,
  BookOpen,
  Code2,
  Cpu,
  Flame,
  FlaskConical,
  Gamepad2,
  Rocket,
  Shield,
  Sparkles,
  Terminal,
} from 'lucide-react';

export const AVATAR_ICONS = [
  { id: 'terminal', label: 'Terminal', Icon: Terminal },
  { id: 'rocket', label: 'Rocket', Icon: Rocket },
  { id: 'atom', label: 'Atom', Icon: Atom },
  { id: 'cpu', label: 'CPU', Icon: Cpu },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'flask', label: 'Lab Flask', Icon: FlaskConical },
  { id: 'binary', label: 'Binary', Icon: Binary },
  { id: 'book', label: 'Scholar', Icon: BookOpen },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'sparkles', label: 'Spark', Icon: Sparkles },
  { id: 'gamepad', label: 'Gamer', Icon: Gamepad2 },
  { id: 'shield', label: 'Shield', Icon: Shield },
] as const;

export const AVATAR_COLORS = [
  '#FF4F00', // Signal Orange
  '#35D07F', // Sync Green
  '#38BDF8', // Telemetry Cyan
  '#6366f1', // Indigo
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#EDEAE0', // Off-White
];
