import React, { useState, useEffect } from 'react';
import { GraduationCap } from 'lucide-react';
import Navbar from './components/Navbar';
import StudentDashboard from './components/StudentDashboard';
import StudentSkeleton from './components/StudentSkeleton';
import ProctorDashboard from './components/ProctorDashboard';
import LoginModal from './components/LoginModal';
import ProctorLoginModal from './components/ProctorLoginModal';
import Toast from './components/Toast';

function readCachedStudent(usn) {
  if (!usn) return null;
  try {
    const raw = localStorage.getItem(`student_data_cache:${usn.trim().toUpperCase()}`);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export default function App() {
  const hasProctorSession = Boolean(sessionStorage.getItem('proctor_session_token'));
  const [currentView, setCurrentView] = useState(() => (hasProctorSession ? 'proctor' : 'student')); // 'student' | 'proctor'
  const [currentUSN, setCurrentUSN] = useState(() => localStorage.getItem('student_usn') || '');
  const [studentData, setStudentData] = useState(() => readCachedStudent(localStorage.getItem('student_usn') || ''));
  const [loading, setLoading] = useState(() => {
    if (hasProctorSession) return false;
    const savedUsn = localStorage.getItem('student_usn');
    return Boolean(savedUsn && !readCachedStudent(savedUsn));
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [showStudentLoginModal, setShowStudentLoginModal] = useState(
    () => !localStorage.getItem('student_usn') && !hasProctorSession
  );
  const [toastMessage, setToastMessage] = useState(null);
  const [toastType, setToastType] = useState('success');
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true
    );
  });

  // Clean up legacy pwa_installed flag so uninstalled apps show Install again
  useEffect(() => {
    localStorage.removeItem('pwa_installed');
  }, []);

  // Listen for live PWA install events & standalone display mode
  useEffect(() => {
    const media = window.matchMedia?.('(display-mode: standalone)');

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      // Browser only fires beforeinstallprompt when the app is NOT currently installed
      setIsAppInstalled(false);
      setDeferredInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    };

    const handleDisplayModeChange = (e) => {
      setIsAppInstalled(Boolean(e.matches || window.navigator?.standalone === true));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    media?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!deferredInstallPrompt) return false;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    const accepted = outcome === 'accepted';
    if (accepted) {
      setIsAppInstalled(true);
      showNotification('BITM Contineo Tracker installed on home screen!', 'success');
    }
    setDeferredInstallPrompt(null);
    return accepted;
  };

  // Light-first Pocket Pass theme (with optional dark mode toggle)
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return false;
  });

  useEffect(() => {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const favicon = document.getElementById('dynamic-favicon');
    const appleIcon = document.getElementById('dynamic-apple-icon');
    const mediaFavicons = document.querySelectorAll('link[rel="icon"][media]');

    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      if (metaTheme) metaTheme.setAttribute('content', '#090D0B');
      if (favicon) favicon.setAttribute('href', '/favicon-dark.png');
      if (appleIcon) appleIcon.setAttribute('href', '/icon-192-dark.png');
      mediaFavicons.forEach((el) => el.setAttribute('href', '/favicon-dark.png'));
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      if (metaTheme) metaTheme.setAttribute('content', '#F4F1EA');
      if (favicon) favicon.setAttribute('href', '/favicon-light.png');
      if (appleIcon) appleIcon.setAttribute('href', '/icon-192.png');
      mediaFavicons.forEach((el) => el.setAttribute('href', '/favicon-light.png'));
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      showNotification(next ? 'Dark mode enabled' : 'Light mode enabled', 'info');
      return next;
    });
  };

  // Proctor Auth State
  const [proctorToken, setProctorToken] = useState(() => sessionStorage.getItem('proctor_session_token') || null);
  const [proctorProfile, setProctorProfile] = useState(() => {
    try {
      const saved = sessionStorage.getItem('proctor_profile');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [showProctorLoginModal, setShowProctorLoginModal] = useState(false);

  useEffect(() => {
    if (currentView === 'student' && currentUSN) {
      const cached = readCachedStudent(currentUSN);
      fetchStudentAttendance(currentUSN, { silent: Boolean(cached) });
    }
  }, [currentView, currentUSN]);

  const showNotification = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
  };

  async function fetchStudentAttendance(usn, { silent = false } = {}) {
    if (!usn || !usn.trim()) {
      setLoading(false);
      setShowStudentLoginModal(true);
      return;
    }
    const cleanUsn = usn.trim().toUpperCase();
    const hasCached = Boolean(readCachedStudent(cleanUsn));
    if (!silent && !hasCached) setLoading(true);
    setLoginError(null);
    try {
      const res = await fetch(`/api/attendance/student/${cleanUsn}`);
      if (!res.ok) {
        throw new Error(`Student ${cleanUsn} not found. Please enter your correct BITM USN.`);
      }
      const data = await res.json();
      if (!data || !data.student) {
        throw new Error(`Student ${cleanUsn} not found. Please enter your correct BITM USN.`);
      }
      setStudentData(data);
      setCurrentUSN(cleanUsn);
      localStorage.setItem('student_usn', cleanUsn);
      try {
        localStorage.setItem(`student_data_cache:${cleanUsn}`, JSON.stringify(data));
      } catch (e) {}
      setShowStudentLoginModal(false);
      setLoginError(null);
      if (!silent) showNotification(`Attendance loaded for ${cleanUsn}`);
    } catch (err) {
      if (!hasCached) {
        setLoginError(err.message || 'Student not found. Please enter your correct BITM USN.');
        setShowStudentLoginModal(true);
      }
    } finally {
      setLoading(false);
    }
  }

  const handleLogoutStudent = () => {
    const oldUsn = localStorage.getItem('student_usn');
    if (oldUsn) localStorage.removeItem(`student_data_cache:${oldUsn.toUpperCase()}`);
    localStorage.removeItem('student_usn');
    setCurrentUSN('');
    setStudentData(null);
    setLoginError(null);
    setShowStudentLoginModal(true);
    showNotification('Logged out successfully', 'info');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (currentUSN) {
      await fetchStudentAttendance(currentUSN);
      showNotification('Attendance records refreshed successfully');
    }
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleSelectStudentFromProctor = (usn) => {
    setCurrentUSN(usn);
    setCurrentView('student');
    showNotification(`Switched to student ${usn}`);
  };

  const handleOpenProctorLogin = () => {
    if (proctorToken) {
      setCurrentView('proctor');
    } else {
      setShowProctorLoginModal(true);
    }
  };

  const handleProctorLoginSuccess = (token, profile) => {
    sessionStorage.setItem('proctor_session_token', token);
    if (profile) {
      sessionStorage.setItem('proctor_profile', JSON.stringify(profile));
      setProctorProfile(profile);
    }
    setProctorToken(token);
    setShowProctorLoginModal(false);
    setShowStudentLoginModal(false);
    setCurrentView('proctor');
    showNotification(`Signed in as ${profile?.name || 'Faculty'}`);
  };

  const handleProctorLogout = () => {
    sessionStorage.removeItem('proctor_session_token');
    sessionStorage.removeItem('proctor_profile');
    setProctorToken(null);
    setProctorProfile(null);
    setCurrentView('student');
    showNotification('Exited faculty administration mode', 'info');
  };

  return (
    <div className="min-h-dvh bg-stone text-ink flex flex-col antialiased transition-colors duration-200">
      {/* Floating Pill Header */}
      <Navbar
        currentView={currentView}
        setCurrentView={(view) => {
          if (view === 'proctor' && !proctorToken) {
            setShowProctorLoginModal(true);
          } else {
            setCurrentView(view);
          }
        }}
        currentStudent={studentData?.student}
        onLogoutStudent={handleLogoutStudent}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        isProctorAuthenticated={Boolean(proctorToken)}
        onOpenProctorLogin={handleOpenProctorLogin}
        onLogoutProctor={handleProctorLogout}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        installPrompt={isAppInstalled ? null : deferredInstallPrompt}
        onInstallApp={handleInstallApp}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 app-enter">
        {currentView === 'student' ? (
          loading ? (
            <StudentSkeleton />
          ) : studentData ? (
            <StudentDashboard
              data={studentData}
              onRefresh={handleRefresh}
              onNotify={showNotification}
              darkMode={darkMode}
              onLogout={handleLogoutStudent}
              onLookupUSN={(usn) => fetchStudentAttendance(usn)}
              installPrompt={isAppInstalled ? null : deferredInstallPrompt}
              isAppInstalled={isAppInstalled}
              onInstallApp={handleInstallApp}
            />
          ) : (
            <div className="py-12 max-w-md mx-auto">
              <div className="rounded-3xl bg-pass text-pass-text p-7 text-center shadow-pass space-y-4">
                <div className="size-12 rounded-full bg-white/10 text-white mx-auto flex items-center justify-center">
                  <GraduationCap className="size-6" />
                </div>
                <h2 className="font-serif text-3xl font-bold text-white">Enter Your USN</h2>
                <p className="text-xs text-white/75 leading-relaxed">
                  Ballari Institute of Technology &amp; Management. Enter your University Seat Number to view your course attendance.
                </p>
                <button
                  type="button"
                  onClick={() => setShowStudentLoginModal(true)}
                  className="w-full h-11 bg-[#E6F2EC] text-[#18221D] rounded-2xl text-xs font-semibold hover:opacity-95 transition-opacity"
                >
                  Enter Student USN
                </button>
              </div>
            </div>
          )
        ) : (
          <ProctorDashboard
            onSelectStudent={handleSelectStudentFromProctor}
            proctorToken={proctorToken}
            proctorProfile={proctorProfile}
            onRequireAuth={() => setShowProctorLoginModal(true)}
            onNotify={showNotification}
            darkMode={darkMode}
          />
        )}
      </main>

      {/* Student Login Switcher Modal */}
      {showStudentLoginModal && !showProctorLoginModal && (
        <LoginModal
          onLogin={(usn) => fetchStudentAttendance(usn)}
          error={loginError}
          onClose={studentData ? () => setShowStudentLoginModal(false) : null}
          onOpenProctorLogin={handleOpenProctorLogin}
        />
      )}

      {/* Proctor Security Verification Modal */}
      {showProctorLoginModal && (
        <ProctorLoginModal
          onClose={() => setShowProctorLoginModal(false)}
          onSuccess={handleProctorLoginSuccess}
        />
      )}

      {/* Toast Notification Container */}
      <Toast
        message={toastMessage}
        type={toastType}
        onClose={() => setToastMessage(null)}
      />
    </div>
  );
}
