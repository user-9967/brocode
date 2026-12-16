import { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, ShieldCheck } from 'lucide-react';

interface AccessGateProps {
  onUnlock: (passkey: string) => void;
}

export function AccessGate({ onUnlock }: AccessGateProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = password.trim();
    if (!entered || checking) return;
    setChecking(true);
    setError('');
    try {
      const res = await fetch('/api/vault?verify=1', {
        headers: { 'x-brocode-key': entered },
        cache: 'no-store',
      });
      if (res.status === 401) {
        setError('ACCESS_DENIED // INVALID PASSKEY');
        return;
      }
      if (!res.ok) {
        setError('VERIFICATION_UNAVAILABLE // TRY AGAIN');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (data.ok) {
        onUnlock(entered);
      } else {
        setError('ACCESS_DENIED // INVALID PASSKEY');
      }
    } catch {
      setError('NETWORK_ERROR // CHECK CONNECTION');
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
        <div className="space-y-2">
          <div className="inline-block px-2.5 py-1 bg-[#FF4F00] text-white font-mono text-xs font-bold tracking-wider">
            BROCODE VAULT
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            ACCESS REQUIRED
          </h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Private squad room. Enter your group passkey to continue.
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
