import React from 'react';
import { ShieldCheck, GraduationCap, RotateCw, Lock, LogOut, Sun, Moon, Download } from 'lucide-react';

export default function Navbar({
  currentView,
  setCurrentView,
  currentStudent,
  onLogoutStudent,
  onRefresh,
  isRefreshing,
  isProctorAuthenticated,
  onOpenProctorLogin,
  onLogoutProctor,
  darkMode,
  onToggleDarkMode,
  installPrompt,
  onInstallApp
}) {
  return (
    <header className="sticky top-0 z-40 pt-3 sm:pt-4 px-4 sm:px-6 bg-stone/90 backdrop-blur-sm transition-colors">
      <div className="max-w-5xl mx-auto rounded-full bg-paper border border-hairline px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4 shadow-pill">
        {/* Institutional Branding */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="size-8 rounded-full bg-ink text-paper font-serif font-semibold text-xs flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            B
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-serif font-semibold text-sm sm:text-base text-ink leading-tight truncate">
                Contineo
              </span>
              <span className="text-[11px] text-ink-soft hidden sm:inline truncate">
                BITM • Attendance SIMS
              </span>
            </div>
            <p className="text-[11px] text-ink-soft leading-tight sm:hidden truncate">
              BITM Attendance
            </p>
          </div>
        </div>

        {/* View Switcher for Verified Faculty */}
        {isProctorAuthenticated && (
          <nav
            className="hidden sm:flex items-center bg-stone p-1 rounded-full border border-hairline"
            aria-label="Faculty navigation"
          >
            <button
              type="button"
              onClick={() => setCurrentView('student')}
              className={`flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium transition-all duration-150 ${
                currentView === 'student'
                  ? 'bg-paper text-ink shadow-sm border border-hairline'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <GraduationCap className="size-3.5" aria-hidden="true" />
              <span>Student</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentView('proctor')}
              className={`flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium transition-all duration-150 ${
                currentView === 'proctor'
                  ? 'bg-paper text-ink shadow-sm border border-hairline'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              <span>Proctor roster</span>
            </button>
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {installPrompt && (
            <button
              type="button"
              onClick={onInstallApp}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold bg-ink text-paper hover:opacity-90 transition-opacity"
              title="Install app to your home screen"
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="size-8 rounded-full bg-stone border border-hairline text-ink-soft hover:text-ink hover:bg-sand flex items-center justify-center transition-colors"
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
          </button>

          {currentStudent && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="size-8 rounded-full bg-stone border border-hairline text-ink-soft hover:text-ink hover:bg-sand flex items-center justify-center transition-colors"
              title="Refresh attendance records"
              aria-label="Refresh attendance records"
            >
              <RotateCw className={`size-3.5 ${isRefreshing ? 'animate-spin text-ink' : ''}`} aria-hidden="true" />
            </button>
          )}

          {isProctorAuthenticated ? (
            <button
              type="button"
              onClick={onLogoutProctor}
              className="h-8 px-3 rounded-full bg-ochre-soft border border-ochre/30 text-ochre text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
              title="Exit faculty view"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Exit faculty</span>
              <span className="sm:hidden">Exit</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenProctorLogin}
              className="h-8 px-3 rounded-full bg-paper border border-hairline text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:bg-sand/60 transition-colors"
              title="Faculty and proctor login"
            >
              <Lock className="size-3.5 text-ink-soft" aria-hidden="true" />
              <span className="hidden sm:inline">Faculty login</span>
              <span className="sm:hidden">Faculty</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Faculty Switcher Pill */}
      {isProctorAuthenticated && (
        <nav
          className="sm:hidden max-w-5xl mx-auto mt-2 flex items-center justify-center gap-1 bg-paper p-1 rounded-full border border-hairline"
          aria-label="Mobile faculty navigation"
        >
          <button
            type="button"
            onClick={() => setCurrentView('student')}
            className={`flex-1 flex items-center justify-center gap-1.5 h-8 rounded-full text-xs font-medium transition-colors ${
              currentView === 'student' ? 'bg-ink text-paper' : 'text-ink-soft'
            }`}
          >
            <GraduationCap className="size-3.5" aria-hidden="true" />
            <span>Student</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('proctor')}
            className={`flex-1 flex items-center justify-center gap-1.5 h-8 rounded-full text-xs font-medium transition-colors ${
              currentView === 'proctor' ? 'bg-ink text-paper' : 'text-ink-soft'
            }`}
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>Proctor</span>
          </button>
        </nav>
      )}
    </header>
  );
}
