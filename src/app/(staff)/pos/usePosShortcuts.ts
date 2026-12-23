"use client";

import { useEffect, useRef } from "react";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function usePosShortcuts({
  onFocusSearch,
  onClearSearch,
  onTogglePayment,
  onSubmitCheckout,
}: {
  onFocusSearch: () => void;
  onClearSearch: () => void;
  onTogglePayment: () => void;
  onSubmitCheckout: () => void;
}) {
  const handlersRef = useRef({
    onFocusSearch,
    onClearSearch,
    onTogglePayment,
    onSubmitCheckout,
  });

  useEffect(() => {
    handlersRef.current = {
      onFocusSearch,
      onClearSearch,
      onTogglePayment,
      onSubmitCheckout,
    };
  }, [onFocusSearch, onClearSearch, onTogglePayment, onSubmitCheckout]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing) return;

      if (event.key === "Escape") {
        handlersRef.current.onClearSearch();
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        handlersRef.current.onSubmitCheckout();
        return;
      }

      if (isTypingTarget(event.target)) return;

      if (event.key === "/" || event.key === "F2") {
        event.preventDefault();
        handlersRef.current.onFocusSearch();
        return;
      }

      if (event.key === "F8") {
        event.preventDefault();
        handlersRef.current.onTogglePayment();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
