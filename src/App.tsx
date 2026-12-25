import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { AccessibilityProvider, useAccessibility } from './lib/accessibility';
import { GuardianSession } from './lib/types';
import { TopBar } from './components/TopBar';
import { LandingPage } from './pages/LandingPage';
import { PhoneAppPage } from './pages/PhoneAppPage';
import { GuardianDashboardPage } from './pages/GuardianDashboardPage';
import { EvidenceVaultPage } from './pages/EvidenceVaultPage';

function RouterShell() {
  const [path, setPath] = useState(() => window.location.pathname || '/');
  const [activeSession, setActiveSession] = useState<GuardianSession | null>(null);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPath: string) => {
    if (nextPath !== path) {
      window.history.pushState({}, '', nextPath);
      setPath(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const guardianMatch = path.match(/^\/guardian\/([A-Za-z0-9]+)/);
  const isMobileFullPhone = path === '/app';

  return (
    <div className="min-h-screen bg-[#080B10] text-slate-100 flex flex-col">
      <div className={isMobileFullPhone ? 'hidden sm:block' : ''}>
        <TopBar
          currentPath={path}
          onNavigate={navigate}
          activeSessionCode={activeSession?.code}
        />
      </div>

      <div className="flex-1">
        {guardianMatch ? (
          <GuardianDashboardPage code={guardianMatch[1].toUpperCase()} onNavigate={navigate} />
        ) : path === '/vault' ? (
          <EvidenceVaultPage />
        ) : path === '/app' ? (
          <PhoneAppPage
            activeSession={activeSession}
            onSessionChange={setActiveSession}
            onNavigate={navigate}
          />
        ) : (
          <LandingPage onNavigate={navigate} onSessionChange={setActiveSession} />
        )}
      </div>
    </div>
  );
}

function MotionShell() {
  const { prefs } = useAccessibility();
  return (
    <MotionConfig reducedMotion={prefs.reducedMotion ? 'always' : 'user'}>
      <RouterShell />
    </MotionConfig>
  );
}

export default function App() {
  return (
    <AccessibilityProvider>
      <MotionShell />
    </AccessibilityProvider>
  );
}
