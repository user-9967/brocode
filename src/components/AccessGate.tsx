import { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, ShieldCheck } from 'lucide-react';

interface AccessGateProps {
  onUnlock: (passkey: string) => void;
}

// SHA-256 hex of "CB108"
const TARGET_HASH =
  '3cc5777dd279ee6b70fbbf70ccbb98596085c36a4e000df1e158e800f116d537';

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function AccessGate({ onUnlock }: AccessGateProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || checking) return;
    setChecking(true);
    setError('');
    try {
      const hash = await sha256Hex(password.trim());
      if (hash === TARGET_HASH) {
        onUnlock(password.trim());
      } else {
        setError('ACCESS_DENIED // INVALID PASSKEY');
      }
    } catch {
      // Fallback if WebCrypto is unavailable in non-secure context
      if (password.trim() === 'CB108') {
        onUnlock(password.trim());
      } else {
        setError('ACCESS_DENIED // INVALID PASSKEY');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-[min(94vw,440px)] telemetry-panel telemetry-reticle p-6 sm:p-8 shadow-2xl space-y-6"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 font-mono text-[11px] text-[var(--text-secondary)]">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#FF4F00]" />
            NX-108 // RESTRICTED_ACCESS
          </span>
          <span className="text-[#35D07F]">● SECURE_GATE</span>
        </div>

        <div className="space-y-2">
          <div className="inline-block px-2.5 py-1 bg-[#FF4F00] text-white font-mono text-xs font-bold tracking-wider">
            BROCODE VAULT
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            CREW AUTHORIZATION REQUIRED
          </h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Enter your group access passkey to unlock the college syllabus, notes, code snippets, and live blackboard.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1.5">
              ACCESS_PASSKEY
            </label>
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-[var(--bg-canvas)] border border-[var(--border-strong)] focus-within:border-[#FF4F00]">
              <Lock size={15} className="text-[#FF4F00] shrink-0" />
              <input
                type="password"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter group passkey..."
                className="flex-1 bg-transparent font-mono text-sm focus:outline-none"
              />
            </div>
            {error && (
              <p className="font-mono text-xs text-[#FF4F00] mt-2">{error}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={checking}
            className="w-full py-2.5 px-4 bg-[#FF4F00] hover:bg-[#e04600] text-white font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck size={15} />
            {checking ? 'VERIFYING...' : 'UNLOCK_MISSION_VAULT'}
          </button>
        </form>

        <div className="hazard-stripe h-2 w-full" />
      </motion.div>
    </div>
  );
}
