"use client";
import { useEffect, useId } from "react";
import type { Locale } from "@/i18n/locales";
import { shareText } from "@/i18n/share";
import { uiText } from "@/i18n/ui";
import { Dialog } from "@/ui/components/dialog";
import { TextField } from "@/ui/components/field";

/**
 * Shown when the browser refuses the clipboard: the link, selected in a
 * read-only field, to copy by hand. Closing returns focus to Share; if the
 * card is replaced or removed while it is open, `fallbackFocus` picks a card.
 */
export default function ShareFallback({ locale, url, onClose, fallbackFocus }: { locale: Locale; url: string; onClose: () => void; fallbackFocus: () => HTMLElement | null }) {
  const text = shareText[locale];
  const fieldId = useId();
  // After the dialog has opened (showModal focuses its first control), move
  // focus to the link and select it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const field = document.getElementById(fieldId);
      if (field instanceof HTMLInputElement) { field.focus(); field.select(); }
    });
    return () => cancelAnimationFrame(frame);
  }, [fieldId]);
  return (
    <Dialog open onClose={onClose} fallbackFocus={fallbackFocus} title={text.fallbackTitle} description={text.fallbackBody} closeLabel={uiText[locale].close}>
      <TextField id={fieldId} label={text.linkLabel} value={url} readOnly dir="ltr" onFocus={(event) => event.currentTarget.select()} data-share-link="" />
    </Dialog>
  );
}
