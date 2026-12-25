import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityPrefs } from './types';

interface AccessibilityContextValue {
  prefs: AccessibilityPrefs;
  toggleHighContrast: () => void;
  toggleDyslexiaFont: () => void;
  toggleLargerText: () => void;
  toggleReducedMotion: () => void;
}

const STORAGE_KEY = 'aurasafe_a11y_prefs_v1';

const defaultPrefs: AccessibilityPrefs = {
  highContrast: false,
  dyslexiaFont: false,
  largerText: false,
  reducedMotion: false,
};

const AccessibilityContext = createContext<AccessibilityContextValue>({
  prefs: defaultPrefs,
  toggleHighContrast: () => {},
  toggleDyslexiaFont: () => {},
  toggleLargerText: () => {},
  toggleReducedMotion: () => {},
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...defaultPrefs, ...JSON.parse(saved) };
    } catch {
      // Ignore storage errors
    }
    return defaultPrefs;
  });

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('a11y-high-contrast', prefs.highContrast);
    html.classList.toggle('a11y-dyslexia', prefs.dyslexiaFont);
    html.classList.toggle('a11y-large-text', prefs.largerText);
    html.classList.toggle('a11y-reduced-motion', prefs.reducedMotion);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }, [prefs]);

  return (
    <AccessibilityContext.Provider
      value={{
        prefs,
        toggleHighContrast: () => setPrefs((p) => ({ ...p, highContrast: !p.highContrast })),
        toggleDyslexiaFont: () => setPrefs((p) => ({ ...p, dyslexiaFont: !p.dyslexiaFont })),
        toggleLargerText: () => setPrefs((p) => ({ ...p, largerText: !p.largerText })),
        toggleReducedMotion: () => setPrefs((p) => ({ ...p, reducedMotion: !p.reducedMotion })),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
