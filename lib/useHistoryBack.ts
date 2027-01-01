"use client";

import { useEffect, useRef } from "react";

let overlaySeq = 0;

function readOverlayStack(state: unknown): string[] {
  if (!state || typeof state !== "object") return [];
  const raw = (state as { oxyOverlays?: unknown }).oxyOverlays;
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Registers a modal/drawer/lightbox in browser history so pressing a phone's
 * Back button closes the overlay instead of exiting the site.
 * Safe for nested overlays and React StrictMode.
 */
export function useOverlayBackHandler(isOpen: boolean, onClose: () => void, name: string) {
  const tokenRef = useRef<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keep a popstate listener while mounted so we catch browser/hardware Back presses.
  useEffect(() => {
    function handlePopState(e: PopStateEvent) {
      const token = tokenRef.current;
      if (!token) return;
      const stack = readOverlayStack(e.state);
      if (!stack.includes(token)) {
        tokenRef.current = null;
        onCloseRef.current();
      }
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Push a history entry when opening; pop it when closed via UI (not Back button).
  useEffect(() => {
    if (isOpen) {
      if (tokenRef.current) {
        const currentStack = readOverlayStack(window.history.state);
        if (currentStack.includes(tokenRef.current)) return;
      }
      const token = `${name}-${++overlaySeq}`;
      tokenRef.current = token;
      const prevState =
        window.history.state && typeof window.history.state === "object"
          ? (window.history.state as Record<string, unknown>)
          : {};
      const nextStack = [...readOverlayStack(prevState), token];
      window.history.pushState({ ...prevState, oxyOverlays: nextStack }, "");
      return;
    }

    const token = tokenRef.current;
    if (token) {
      tokenRef.current = null;
      const stack = readOverlayStack(window.history.state);
      if (stack[stack.length - 1] === token) {
        window.history.back();
      }
    }
  }, [isOpen, name]);
}
