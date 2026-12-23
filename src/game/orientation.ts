import { useEffect, useState } from 'react';

interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableScreenOrientation {
  lock?: (orientation: 'landscape' | 'portrait' | 'any' | 'natural') => Promise<void>;
  unlock?: () => void;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isMobileOrTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const minEdge = Math.min(window.innerWidth, window.innerHeight);
  return coarse || minEdge <= 640;
}

export function isCssPortraitRotated(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

export function mapTouchDeltaToGameFrame(dx: number, dy: number): { dx: number; dy: number } {
  // When .game-frame-16x9 is rotated 90deg clockwise in portrait mode:
  // inverse rotation (-90deg) maps screen (dx, dy) -> game (dy, -dx)
  if (isCssPortraitRotated()) {
    return { dx: dy, dy: -dx };
  }
  return { dx, dy };
}

export async function enterLandscapeFullscreen(lockOrientation = true): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  let enteredFullscreen = isFullscreenActive();

  if (!enteredFullscreen) {
    const el = document.documentElement as FullscreenEl;
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        enteredFullscreen = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        enteredFullscreen = true;
      }
    } catch {
      // Browser/iframe policy may block fullscreen; proceed gracefully
    }
  }

  if (lockOrientation && typeof screen !== 'undefined') {
    const orient = screen.orientation as LockableScreenOrientation | undefined;
    try {
      if (orient && typeof orient.lock === 'function') {
        await orient.lock('landscape');
      }
    } catch {
      // iOS / desktop browsers may ignore orientation.lock safely
    }
  }

  return enteredFullscreen;
}

export async function exitLandscapeFullscreen(): Promise<void> {
  if (typeof screen !== 'undefined') {
    const orient = screen.orientation as LockableScreenOrientation | undefined;
    try {
      orient?.unlock?.();
    } catch {
      // Ignore unlock errors
    }
  }

  if (typeof document !== 'undefined' && isFullscreenActive()) {
    const doc = document as FullscreenDoc;
    try {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }
}

export function unlockScreenOrientation(): void {
  if (typeof screen === 'undefined') return;
  const orient = screen.orientation as LockableScreenOrientation | undefined;
  try {
    orient?.unlock?.();
  } catch {
    // Ignore
  }
}

export async function toggleLandscapeFullscreen(): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitLandscapeFullscreen();
    return false;
  }
  return enterLandscapeFullscreen(true);
}

export interface ViewportOrientationState {
  width: number;
  height: number;
  isPortrait: boolean;
  isLandscape: boolean;
  isShortLandscape: boolean;
  isFullscreen: boolean;
  isTouchDevice: boolean;
}

function readViewportState(): ViewportOrientationState {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isPortrait: false,
      isLandscape: true,
      isShortLandscape: false,
      isFullscreen: false,
      isTouchDevice: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const isLandscape = width >= height;
  const isShortLandscape = isLandscape && height <= 560;
  return {
    width,
    height,
    isPortrait,
    isLandscape,
    isShortLandscape,
    isFullscreen: isFullscreenActive(),
    isTouchDevice: isMobileOrTouchDevice(),
  };
}

export function useViewportOrientation(): ViewportOrientationState {
  const [state, setState] = useState<ViewportOrientationState>(() => readViewportState());

  useEffect(() => {
    const sync = () => setState(readViewportState());
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    const orient = typeof screen !== 'undefined' ? screen.orientation : undefined;
    orient?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      orient?.removeEventListener?.('change', sync);
    };
  }, []);

  return state;
}
