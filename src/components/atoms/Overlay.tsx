"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Open dialogs, so the page stays locked until the last one closes.
let openCount = 0;

/**
 * Full-screen backdrop for dialogs. Rendered straight into <body> so no page wrapper (sticky bars, scroll areas,
 * transforms) can clip it or paint over it, and the page behind does not scroll while it is open.
 */
export function Overlay({ className = "", onClose, children }: { className?: string; onClose?: () => void; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const body = document.body;
    if (openCount++ === 0) {
      // Keep the width steady when the scrollbar disappears.
      const gap = window.innerWidth - document.documentElement.clientWidth;
      body.style.overflow = "hidden";
      if (gap > 0) body.style.paddingRight = `${gap}px`;
    }
    return () => {
      if (--openCount === 0) {
        body.style.overflow = "";
        body.style.paddingRight = "";
      }
    };
  }, []);
  if (!mounted) return null;
  return createPortal(
    <div className={`fixed inset-0 z-50 h-[100dvh] overflow-y-auto overscroll-contain bg-slate-900/40 ${className}`} onClick={onClose}>
      {children}
    </div>,
    document.body,
  );
}
