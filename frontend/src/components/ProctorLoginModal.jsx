import React, { useState, useEffect } from 'react';
import { BadgeCheck, ArrowRight, X, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';

export default function ProctorLoginModal({ onClose, onSuccess }) {
  const [keyInput, setKeyInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/proctor-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secretKey: keyInput.trim() })
      });

      if (!res.ok) {
        throw new Error('Invalid proctor security passkey. Access denied.');
      }

      const data = await res.json();
      onSuccess(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-stone/95 backdrop-blur-[2px] flex flex-col justify-between p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proctor-auth-title"
    >
      {/* Minimal Pocket Header */}
      <div className="max-w-md w-full mx-auto pt-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="size-8 rounded-full bg-ink text-paper font-serif font-semibold text-xs flex items-center justify-center">
            B
          </span>
          <div>
            <p className="font-serif font-semibold text-sm text-ink leading-tight">Contineo</p>
            <p className="text-[11px] text-ink-soft">Faculty Portal</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 rounded-full bg-paper border border-hairline text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:bg-sand/60 transition-colors"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Student USN</span>
        </button>
      </div>

      {/* Centered Faculty Login Pass */}
      <div className="flex-1 flex items-center justify-center">
        <section className="rounded-3xl bg-paper border border-hairline p-6 sm:p-7 flex flex-col gap-5 max-w-md w-full shadow-card relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 size-8 rounded-full bg-stone text-ink-soft hover:text-ink flex items-center justify-center transition-colors"
            aria-label="Close dialog"
          >
            <X className="size-4" aria-hidden="true" />
          </button>

          <div className="flex items-center justify-between pr-9">
            <span className="font-mono text-[11px] text-ink-soft uppercase tracking-wider">
              FACULTY ACCESS
            </span>
            <span className="size-9 rounded-full bg-stone border border-hairline flex items-center justify-center text-ink">
              <BadgeCheck className="size-5" aria-hidden="true" />
            </span>
          </div>

          <div>
            <h2
              id="proctor-auth-title"
              className="font-serif font-bold text-3xl tracking-tight text-ink"
            >
              Faculty Login
            </h2>
            <p className="text-xs text-ink-soft mt-1.5 leading-relaxed">
              Enter your BITM proctor security passkey to manage course attendance records.
            </p>
          </div>

          {error && (
            <div
              className="p-3 bg-ochre-soft border border-ochre/30 rounded-2xl flex items-center gap-2.5 text-xs text-ochre"
              role="alert"
            >
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="proctor-key" className="text-xs font-medium text-ink">
                Proctor security passkey
              </label>
              <input
                id="proctor-key"
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Enter passkey"
                required
                autoFocus
                className="w-full h-11 px-4 rounded-2xl bg-stone border border-hairline text-sm font-mono text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !keyInput.trim()}
              className="w-full h-12 rounded-2xl bg-ink text-paper font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity mt-1"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Verifying credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Contineo</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <p className="text-[11px] text-ink-soft text-center pt-1">
            Student access is restricted to their individual seat number.
          </p>
        </section>
      </div>

      <footer className="py-3 text-center text-[11px] text-ink-soft">
        Contineo SIMS simulator • API health
      </footer>
    </div>
  );
}
