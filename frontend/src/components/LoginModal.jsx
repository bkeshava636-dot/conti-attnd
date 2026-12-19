import React, { useState, useEffect, useRef } from 'react';
import { GraduationCap, ArrowRight, AlertCircle, X, Loader2 } from 'lucide-react';

export default function LoginModal({ onLogin, error, onClose }) {
  const [usnInput, setUsnInput] = useState('');
  const [loading, setLoading] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    const prevFocused = document.activeElement;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = usnInput.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    await onLogin(clean);
    setLoading(false);
  };

  return (
    <div
      className="fixed inset-0 bg-stone/95 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
    >
      <div ref={dialogRef} className="w-full max-w-md flex flex-col gap-4 relative">
        {/* Centered Pocket Pass Card */}
        <section className="rounded-3xl bg-pass text-pass-text border border-white/10 p-6 sm:p-8 flex flex-col gap-5 sm:gap-6 shadow-pass relative">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] sm:text-xs text-white/75 uppercase tracking-wider">
              BITM • SIMS PORTAL
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="size-9 sm:size-10 rounded-full bg-white/10 flex items-center justify-center text-white">
                <GraduationCap className="size-5" aria-hidden="true" />
              </span>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="size-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="Close dialog"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <h2
              id="login-title"
              className="font-serif font-bold text-3xl sm:text-4xl tracking-tight text-white"
            >
              Enter Your USN
            </h2>
            <p className="text-xs sm:text-sm text-white/75 mt-2 leading-relaxed">
              Ballari Institute of Technology &amp; Management. Enter your University Seat Number to view your course attendance.
            </p>
          </div>

          {error && (
            <div
              className="p-3 bg-[#FDF3DF] border border-[#8A5300]/30 rounded-2xl flex items-start gap-2.5 text-xs text-[#8A5300]"
              role="alert"
            >
              <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="font-medium leading-snug">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <label
              htmlFor="student-usn"
              className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-white/80"
            >
              University Seat Number (USN)
            </label>
            <input
              id="student-usn"
              type="text"
              value={usnInput}
              onChange={(e) => setUsnInput(e.target.value.toUpperCase())}
              placeholder="E.G. 3BR23CS001"
              autoComplete="off"
              required
              autoFocus
              className="w-full h-12 px-4 rounded-2xl bg-white text-[#18221D] font-mono text-sm uppercase tracking-wider placeholder:text-[#5B645E]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6F2EC]"
            />

            <button
              type="submit"
              disabled={loading || !usnInput.trim()}
              className="w-full h-12 rounded-2xl bg-[#E6F2EC] text-[#18221D] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity mt-1"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Checking roster...</span>
                </>
              ) : (
                <>
                  <span>View My Attendance</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </section>

        {/* Subtle Sample USN Hint */}
        <div className="rounded-2xl bg-paper border border-hairline px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-ink-soft">Try sample USN</span>
          <button
            type="button"
            onClick={() => setUsnInput('3BR23CS001')}
            className="font-mono text-xs font-medium text-ink px-2.5 py-1 rounded-full bg-stone border border-hairline hover:bg-sand transition-colors"
          >
            3BR23CS001
          </button>
        </div>
      </div>
    </div>
  );
}
