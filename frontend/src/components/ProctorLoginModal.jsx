import React, { useState, useEffect } from 'react';
import { BadgeCheck, ArrowRight, X, AlertCircle, Loader2, ArrowLeft, Copy, Check, BookOpen, Download } from 'lucide-react';
import BrandLogo from './BrandLogo';

const EXTENSION_ZIP_URL = 'https://github.com/bkeshava636-dot/conti-attnd/raw/main/contineo-attendance-collector.zip';

function ProctorQuickGuide() {
  return (
    <div className="rounded-2xl bg-stone border border-hairline p-3.5 space-y-2.5 text-[11px] text-ink-soft">
      <div className="flex items-center gap-1.5 text-ink font-semibold text-xs">
        <BookOpen className="size-3.5 text-sage shrink-0" aria-hidden="true" />
        <span>Quick Setup Manual for Proctors</span>
      </div>
      <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
        <li>Create your account using your BITM email, password, and department invite code.</li>
        <li>
          Install the{' '}
          <a
            href={EXTENSION_ZIP_URL}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-sage hover:underline inline-flex items-center gap-0.5"
          >
            Chrome Extension (.zip)
            <Download className="size-3" aria-hidden="true" />
          </a>{' '}
          (extract &rarr; <code className="font-mono text-ink">chrome://extensions</code> &rarr; Developer mode &rarr; Load unpacked).
        </li>
        <li>Your extension connects automatically on signup (or click <strong>Connect Extension</strong> on your dashboard later).</li>
        <li>Just log in to <strong className="text-ink">bitm.contineo.in</strong> — your mentees sync automatically from the Counselling tab.</li>
      </ol>
    </div>
  );
}

function broadcastExtensionConnect({ syncKey, proctorId, proctorName }) {
  try {
    window.postMessage(
      {
        type: 'CONTINEO_EXTENSION_AUTOCONNECT',
        backendUrl: window.location.origin,
        syncKey,
        proctorId,
        proctorName
      },
      window.location.origin
    );
  } catch (e) {}
}

export default function ProctorLoginModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [proctorIdInput, setProctorIdInput] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/proctor-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proctorId: proctorIdInput.trim(),
          secretKey: keyInput.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Invalid proctor credentials or sync key. Access denied.');
      }

      onSuccess(data.token, {
        proctorId: data.proctorId,
        name: data.name || data.proctorId,
        email: data.email || ''
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!nameInput.trim() || !emailInput.trim() || !keyInput.trim() || !inviteCodeInput.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/proctor-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.trim(),
          email: emailInput.trim(),
          passkey: keyInput.trim(),
          inviteCode: inviteCodeInput.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not create proctor account.');
      }

      // Automatically hand the personal sync key straight to the Chrome extension
      broadcastExtensionConnect({
        syncKey: data.syncKey,
        proctorId: data.proctorId,
        proctorName: data.name
      });

      setCreatedResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyKey = () => {
    if (!createdResult?.syncKey) return;
    navigator.clipboard.writeText(createdResult.syncKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleEnterDashboard = () => {
    if (!createdResult) return;
    onSuccess(createdResult.token, {
      proctorId: createdResult.proctorId,
      name: createdResult.name || createdResult.proctorId,
      email: createdResult.email || ''
    });
  };

  return (
    <div
      className="fixed inset-0 bg-stone/95 backdrop-blur-[2px] flex flex-col justify-between p-4 z-50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proctor-auth-title"
    >
      {/* Minimal Pocket Header */}
      <div className="max-w-md w-full mx-auto pt-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="size-8 rounded-lg shrink-0" />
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

      {/* Centered Faculty Login / Register Pass */}
      <div className="flex-1 flex items-center justify-center py-6">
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

          {createdResult ? (
            <div className="flex flex-col gap-4">
              <div>
                <h2 id="proctor-auth-title" className="font-serif font-bold text-2xl tracking-tight text-ink">
                  Account Ready
                </h2>
                <p className="text-xs text-ink-soft mt-1.5 leading-relaxed">
                  Welcome, <strong className="text-ink">{createdResult.name}</strong>. Your Chrome extension was notified to auto-connect.
                </p>
              </div>

              <div className="rounded-2xl bg-stone border border-hairline p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-ink-soft">Backup Personal Sync Key</span>
                  <button
                    type="button"
                    onClick={handleCopyKey}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sage hover:opacity-80"
                  >
                    {copiedKey ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="font-mono text-[11px] text-ink break-all select-all">
                  {createdResult.syncKey}
                </p>
                <p className="text-[10.5px] text-ink-soft">
                  Only needed if you install the extension later or switch laptops.
                </p>
              </div>

              <ProctorQuickGuide />

              <button
                type="button"
                onClick={handleEnterDashboard}
                className="w-full h-12 rounded-2xl bg-ink text-paper font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <span>Go to My Dashboard</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <div>
                <h2
                  id="proctor-auth-title"
                  className="font-serif font-bold text-3xl tracking-tight text-ink"
                >
                  {mode === 'login' ? 'Faculty Login' : 'Create Account'}
                </h2>
                <p className="text-xs text-ink-soft mt-1.5 leading-relaxed">
                  {mode === 'login'
                    ? 'Sign in with your BITM email and password to manage your mentees.'
                    : 'Set up your proctor account once. Your Chrome extension connects automatically.'}
                </p>
              </div>

              {/* Mode Switcher */}
              <div className="flex items-center bg-stone p-1 rounded-full border border-hairline" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => { setMode('login'); setError(null); }}
                  className={`flex-1 h-8 rounded-full text-xs font-medium transition-colors ${
                    mode === 'login' ? 'bg-paper text-ink shadow-sm border border-hairline' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => { setMode('register'); setError(null); }}
                  className={`flex-1 h-8 rounded-full text-xs font-medium transition-colors ${
                    mode === 'register' ? 'bg-paper text-ink shadow-sm border border-hairline' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  Create Account
                </button>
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

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="proctor-id" className="text-xs font-medium text-ink">
                      Email or Proctor ID <span className="text-ink-soft font-normal">(optional with sync key)</span>
                    </label>
                    <input
                      id="proctor-id"
                      type="text"
                      value={proctorIdInput}
                      onChange={(e) => setProctorIdInput(e.target.value)}
                      placeholder="proctor@bitm.edu.in"
                      autoFocus
                      className="w-full h-11 px-4 rounded-2xl bg-stone border border-hairline text-sm font-mono text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="proctor-key" className="text-xs font-medium text-ink">
                      Password or Sync Key
                    </label>
                    <input
                      id="proctor-key"
                      type="password"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="Enter password"
                      required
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
              ) : (
                <form onSubmit={handleRegister} className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="reg-name" className="text-xs font-medium text-ink">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Prof. Sharma"
                      required
                      autoFocus
                      className="w-full h-10 px-4 rounded-2xl bg-stone border border-hairline text-sm text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="reg-email" className="text-xs font-medium text-ink">
                      Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="sharma@bitm.edu.in"
                      required
                      className="w-full h-10 px-4 rounded-2xl bg-stone border border-hairline text-sm font-mono text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="reg-pass" className="text-xs font-medium text-ink">
                      Choose Password
                    </label>
                    <input
                      id="reg-pass"
                      type="password"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="At least 6 characters"
                      minLength={6}
                      required
                      className="w-full h-10 px-4 rounded-2xl bg-stone border border-hairline text-sm font-mono text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="reg-invite" className="text-xs font-medium text-ink">
                      Department Invite Code
                    </label>
                    <input
                      id="reg-invite"
                      type="text"
                      value={inviteCodeInput}
                      onChange={(e) => setInviteCodeInput(e.target.value)}
                      placeholder="Enter invite code"
                      required
                      className="w-full h-10 px-4 rounded-2xl bg-stone border border-hairline text-sm font-mono text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !nameInput.trim() || !emailInput.trim() || !keyInput.trim() || !inviteCodeInput.trim()}
                    className="w-full h-12 rounded-2xl bg-ink text-paper font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity mt-1"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        <span>Creating account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Proctor Account</span>
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  <ProctorQuickGuide />
                </form>
              )}
            </>
          )}
        </section>
      </div>

      <footer className="py-3 text-center text-[11px] text-ink-soft">
        Contineo SIMS simulator • API health
      </footer>
    </div>
  );
}
