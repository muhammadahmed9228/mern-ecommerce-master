import { useEffect, useRef } from "react";

const FOCUSABLE = ["a[href]", "button:not(:disabled)", "input:not(:disabled)", "select:not(:disabled)", "textarea:not(:disabled)", "[tabindex]"]
  .map((selector) => `${selector}:not([tabindex="-1"])`).join(", ");

// Put the returned ref on an element with role="dialog" and tabIndex={-1}. While
// open: focus moves in and stays there, Escape closes, and the page behind
// doesn't scroll. On close, focus goes back to where it was.
// Focus starts on the element with data-autofocus, or else on the dialog itself.
export default function useDialog(isOpen, onClose) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    (dialog.querySelector("[data-autofocus]") || dialog).focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onCloseRef.current();
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length);
      const { activeElement } = document;
      const isInside = dialog.contains(activeElement) && activeElement !== dialog;
      const edge = event.shiftKey ? focusable[0] : focusable.at(-1);
      if (isInside && activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  return dialogRef;
}
