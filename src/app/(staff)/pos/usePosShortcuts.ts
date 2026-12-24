"use client";

import { useEffect, useRef } from "react";

type PosShortcutHandlers = {
  onFocusSearch: () => void;
  onClearSearch: () => void;
  onTogglePayment: () => void;
  onCheckout: () => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function usePosShortcuts(handlers: PosShortcutHandlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  }, [handlers]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing) return;

      if (event.key === "Escape") {
        ref.current.onClearSearch();
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        ref.current.onCheckout();
        return;
      }

      if (isTypingTarget(event.target)) return;

      if ((event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) || event.key === "F2") {
        event.preventDefault();
        ref.current.onFocusSearch();
        return;
      }

      if (event.key === "F8") {
        event.preventDefault();
        ref.current.onTogglePayment();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
