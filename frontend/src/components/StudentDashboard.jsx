import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Copy,
  Check,
  Search,
  Smartphone,
  X,
  Download,
  LogOut,
  Clock
} from 'lucide-react';
import BrandLogo from './BrandLogo';

function formatSyncTimestamp(isoString) {
  if (!isoString) return 'Contineo live record';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Contineo live record';
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const datePart = isToday
    ? 'Today'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const timePart = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `Synced ${datePart} • ${timePart}`;
}

export default function StudentDashboard({
  data,
  onNotify,
  onLogout,
  onLookupUSN,
  installPrompt,
  isAppInstalled = false,
  onInstallApp
}) {
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'SHORTAGE' | 'SAFE'
  const [searchQuery, setSearchQuery] = useState('');
  const [quickUsn, setQuickUsn] = useState(data?.student?.usn || '');
  const [copiedUSN, setCopiedUSN] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const installBtnRef = useRef(null);
  const installDialogRef = useRef(null);
  const installCloseBtnRef = useRef(null);

  useEffect(() => {
    if (!showInstallModal) return;
    const prevFocused = document.activeElement;
    requestAnimationFrame(() => {
      installCloseBtnRef.current?.focus();
    });

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowInstallModal(false);
        return;
      }
      if (e.key === 'Tab' && installDialogRef.current) {
        const focusable = installDialogRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
      requestAnimationFrame(() => {
        if (installBtnRef.current) {
          installBtnRef.current.focus();
        } else if (prevFocused && typeof prevFocused.focus === 'function') {
          prevFocused.focus();
        }
      });
    };
  }, [showInstallModal]);

  const student = data?.student;
  const subjects = data?.subjects || [];

  useEffect(() => {
    if (student?.usn) setQuickUsn(student.usn);
  }, [student?.usn]);

  const shortageSubjects = useMemo(
    () => subjects.filter((s) => Number(s.attendance_percentage) < 85),
    [subjects]
  );
  const safeSubjects = useMemo(
    () => subjects.filter((s) => Number(s.attendance_percentage) >= 85),
    [subjects]
  );
  const shortageCount = shortageSubjects.length;
  const safeCount = safeSubjects.length;
  const allCoursesSafe = subjects.length > 0 && shortageCount === 0;
  const safeSharePct = subjects.length > 0 ? Math.round((safeCount / subjects.length) * 100) : 0;

  const processedSubjects = useMemo(() => {
    if (!subjects.length) return [];
    return subjects
      .filter((sub) => {
        const pct = Number(sub.attendance_percentage) || 0;
        if (filter === 'SHORTAGE' && pct >= 85) return false;
        if (filter === 'SAFE' && pct < 85) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            sub.course_code.toLowerCase().includes(q) ||
            sub.subject_name.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => Number(a.attendance_percentage) - Number(b.attendance_percentage));
  }, [subjects, filter, searchQuery]);

  if (!data || !student) {
    return (
      <div className="text-center py-20 bg-paper border border-hairline rounded-3xl shadow-card max-w-md mx-auto">
        <p className="text-ink-soft text-sm">No verified attendance record loaded.</p>
      </div>
    );
  }

  const handleCopyUSN = () => {
    navigator.clipboard.writeText(student.usn);
    setCopiedUSN(true);
    onNotify?.(`USN ${student.usn} copied to clipboard`);
    setTimeout(() => setCopiedUSN(false), 2000);
  };

  const handleQuickCheck = (e) => {
    e.preventDefault();
    const clean = quickUsn.trim().toUpperCase();
    if (!clean) return;
    if (onLookupUSN) {
      onLookupUSN(clean);
    }
  };

  const handleConfirmInstall = async () => {
    if (installPrompt && onInstallApp) {
      await onInstallApp();
    }
    setShowInstallModal(false);
  };

  return (
    <div className="max-w-md md:max-w-5xl mx-auto flex flex-col gap-4 pb-8">
      {/* Digital Student Pocket Pass Card */}
      <section className="rounded-3xl bg-pass text-pass-text border border-white/10 p-5 sm:p-7 flex flex-col gap-5 shadow-pass">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs text-white/80 tracking-wider uppercase font-tabular">
            <span>{student.usn}</span>
            <span>•</span>
            <span>{student.semester || 'SEM03'}</span>
            <button
              type="button"
              onClick={handleCopyUSN}
              className="ml-1 text-white/60 hover:text-white transition-colors"
              title="Copy USN"
              aria-label="Copy USN"
            >
              {copiedUSN ? (
                <Check className="size-3.5 text-[#74C69D]" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {subjects.length === 0 ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 text-white text-[11px] font-semibold">
                No Data
              </span>
            ) : allCoursesSafe ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E6F2EC] text-[#2D6A4F] text-[11px] font-semibold">
                All Safe (85%+)
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FDF3DF] text-[#8A5300] text-[11px] font-semibold">
                Shortage (&lt;85%)
              </span>
            )}
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-white/75 truncate">{student.name}</p>
            <h1 className="font-serif font-bold text-3xl sm:text-4xl tracking-tight text-white mt-1 leading-tight">
              {subjects.length === 0
                ? 'No Courses Yet'
                : allCoursesSafe
                  ? 'All Courses Safe'
                  : `${shortageCount} ${shortageCount === 1 ? 'Course' : 'Courses'} Below 85%`}
            </h1>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[11px] text-white/75">Safe courses (85%+)</p>
            <p
              className={`text-sm sm:text-base font-semibold font-mono font-tabular ${
                allCoursesSafe ? 'text-[#E6F2EC]' : 'text-[#FDF3DF]'
              }`}
            >
              {safeCount} / {subjects.length}
            </p>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="mt-2 inline-flex items-center gap-1 text-[11px] text-white/65 hover:text-white transition-colors"
              >
                <LogOut className="size-3" aria-hidden="true" />
                <span>Log out</span>
              </button>
            )}
          </div>
        </div>

        {/* Per-Subject Safe vs Shortage Bar + Sync Date & Time */}
        <div className="pt-3 border-t border-white/15 flex flex-col gap-2">
          <div className="h-2 rounded-full bg-white/15 overflow-hidden flex">
            {subjects.length > 0 && (
              <>
                <div
                  className="h-full bg-[#74C69D] transition-all duration-300"
                  style={{ width: `${safeSharePct}%` }}
                />
                {shortageCount > 0 && (
                  <div
                    className="h-full bg-[#FBBF68] transition-all duration-300"
                    style={{ width: `${100 - safeSharePct}%` }}
                  />
                )}
              </>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] text-white/75 font-mono">
            <span>
              {safeCount} safe • {shortageCount} shortage (&lt;85%)
            </span>
            <span
              className="inline-flex items-center gap-1 text-white/80"
              title={student.updated_at ? new Date(student.updated_at).toLocaleString() : undefined}
            >
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              {formatSyncTimestamp(student.updated_at)}
            </span>
          </div>
        </div>
      </section>

      {/* Inline USN Quick-Check Pill */}
      <form
        onSubmit={handleQuickCheck}
        className="rounded-full bg-paper border border-hairline p-1.5 flex items-center gap-2 max-w-md w-full md:mx-0"
      >
        <input
          type="text"
          value={quickUsn}
          onChange={(e) => setQuickUsn(e.target.value.toUpperCase())}
          placeholder="Enter USN (e.g. 3BR23CS001)"
          aria-label="Quick check USN"
          className="flex-1 h-8 pl-3 pr-2 bg-transparent text-xs font-mono uppercase text-ink placeholder:text-ink-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink rounded-full"
        />
        <button
          type="submit"
          className="h-8 px-4 rounded-full bg-ink text-paper text-xs font-semibold shrink-0 hover:opacity-90 transition-opacity"
        >
          Check
        </button>
      </form>

      {/* Courses Section Header + Filter Pills */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-serif font-semibold text-base sm:text-lg text-ink">
              Courses
            </h2>
            {subjects.length === 0 ? (
              <span className="text-[11px] font-medium text-ink-soft">
                No courses recorded
              </span>
            ) : shortageCount > 0 ? (
              <span className="text-[11px] font-medium text-ochre">
                {shortageCount} shortage (&lt;85%)
              </span>
            ) : (
              <span className="text-[11px] font-medium text-sage">
                All safe (85%+)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative hidden md:block">
              <Search className="size-3.5 text-ink-soft absolute left-3 top-2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search course..."
                className="h-7 w-44 rounded-full bg-paper border border-hairline pl-8 pr-3 text-xs text-ink placeholder:text-ink-soft/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
            </div>

            <div className="flex items-center gap-1 bg-paper p-0.5 rounded-full border border-hairline" role="group" aria-label="Course filters">
              {[
                { id: 'ALL', label: `All (${subjects.length})` },
                { id: 'SHORTAGE', label: `<85% (${shortageCount})` },
                { id: 'SAFE', label: `Safe (${safeSubjects.length})` }
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`h-6 px-2.5 rounded-full text-[11px] font-medium transition-colors ${
                    filter === item.id
                      ? 'bg-ink text-paper'
                      : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2-Column Compact Pocket Bento (4 columns on desktop) */}
        {processedSubjects.length === 0 ? (
          <div className="rounded-2xl bg-paper border border-hairline p-8 text-center">
            <p className="text-xs text-ink-soft">No courses match your filter.</p>
            <button
              type="button"
              onClick={() => {
                setFilter('ALL');
                setSearchQuery('');
              }}
              className="mt-3 h-8 px-3.5 rounded-full bg-ink text-paper text-xs font-semibold"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {processedSubjects.map((sub) => {
              const pct = Number(sub.attendance_percentage) || 0;
              const isShortage = pct < 85;
              return (
                <div
                  key={sub.course_code}
                  className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 transition-colors ${
                    isShortage
                      ? 'bg-ochre-soft border-ochre/30'
                      : 'bg-paper border-hairline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[11px] ${
                        isShortage ? 'text-ochre font-medium' : 'text-ink-soft'
                      }`}
                    >
                      {sub.course_code}
                    </span>
                    {isShortage ? (
                      <span className="text-[10px] font-semibold text-ochre">&lt;85%</span>
                    ) : (
                      <span className="size-2 rounded-full bg-sage" aria-label="Safe" />
                    )}
                  </div>

                  <p className="text-xs font-semibold text-ink leading-snug line-clamp-2">
                    {sub.subject_name}
                  </p>

                  <span
                    className={`font-serif font-bold text-2xl sm:text-3xl font-tabular leading-none ${
                      isShortage ? 'text-ochre' : 'text-ink'
                    }`}
                  >
                    {pct.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Install App Card (hidden once installed) */}
      {!isAppInstalled && (
        <section className="rounded-2xl bg-paper border border-hairline p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="size-10 rounded-xl bg-ink text-paper flex items-center justify-center shrink-0">
              <Smartphone className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">Install Contineo App</p>
              <p className="text-[11px] text-ink-soft truncate">
                Add to home screen for 1-tap access
              </p>
            </div>
          </div>
          <button
            ref={installBtnRef}
            type="button"
            onClick={() => setShowInstallModal(true)}
            className="h-8 px-3.5 rounded-full bg-ink text-paper text-xs font-semibold shrink-0 hover:opacity-90 transition-opacity"
          >
            Install
          </button>
        </section>
      )}

      {/* Add to Home Screen Sheet */}
      {!isAppInstalled && showInstallModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install Contineo Pocket Pass"
        >
          <div ref={installDialogRef} className="w-full max-w-md rounded-3xl bg-paper border border-hairline p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandLogo className="size-9 rounded-xl shrink-0" />
                <div>
                  <p className="font-serif font-semibold text-sm text-ink">
                    Contineo Pocket Pass
                  </p>
                  <p className="text-[11px] text-ink-soft">BITM Attendance Tracker</p>
                </div>
              </div>
              <button
                ref={installCloseBtnRef}
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="size-8 rounded-full bg-stone text-ink-soft hover:text-ink flex items-center justify-center"
                aria-label="Close install dialog"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-ink-soft leading-relaxed">
              Install Contineo on your phone for offline-ready instant attendance checks without opening a browser tab.
            </p>

            <div className="rounded-2xl bg-stone border border-hairline p-3.5 flex flex-col gap-2 text-xs text-ink">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-paper border border-hairline">
                  1
                </span>
                <span>
                  Tap <strong>Add to Home Screen</strong> in your browser menu
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-paper border border-hairline">
                  2
                </span>
                <span>Launch directly from your home screen</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmInstall}
              className="w-full h-11 rounded-2xl bg-ink text-paper font-semibold text-xs inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{installPrompt ? 'Install Now' : 'Got It'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
