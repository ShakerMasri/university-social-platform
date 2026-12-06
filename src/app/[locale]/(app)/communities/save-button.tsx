"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/app/use-hydrated";
import type { Locale } from "@/i18n/locales";
import { saveText } from "@/i18n/saved";
import { savedReply } from "@/server/saved/policy";
import { Button } from "@/ui/components/button";
import { useToast } from "@/ui/components/toast";
import { BookmarkIcon } from "@/ui/icons";
import { markFocusRecovery } from "../focus-recovery";
import styles from "./save-button.module.css";

/**
 * Save on a post (plan C3): a toggle button whose name stays "Save" and whose
 * state is `aria-pressed`. The request is a desired state, so pressing again
 * after an unconfirmed reply is safe. The button only ever shows a confirmed
 * state. A refused save (the viewer lost access) leaves the button in place,
 * unavailable but still focused (review P3-2: hiding a focused button drops
 * keyboard focus), and refreshes the page so it can show the "no access"
 * state. Disabled until hydrated, like the vote buttons, so an early press is
 * never lost.
 */
export function SaveButton({ locale, communityId, postId, initial, describedBy }: {
  locale: Locale; communityId: string; postId: string; initial: boolean;
  /** Id of the post title, so each card's Save button is distinct. */
  describedBy: string;
}) {
  const router = useRouter(), toast = useToast(), text = saveText[locale], hydrated = useHydrated();
  const [source, setSource] = useState(initial), [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false), [unavailable, setUnavailable] = useState(false);
  const pending = useRef<AbortController | null>(null);
  if (source !== initial) { setSource(initial); setSaved(initial); setBusy(false); setUnavailable(false); }
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, [communityId, postId]);

  async function toggle() {
    if (pending.current || unavailable) return;
    const desired = !saved, controller = new AbortController();
    pending.current = controller; setBusy(true);
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(`/api/communities/${communityId}/posts/${postId}/save`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ saved: desired }),
        cache: "no-store", signal: controller.signal,
      });
      if (pending.current !== controller) return;
      if ([401, 403, 404].includes(response.status)) {
        // If the refresh turns the page into "no access", that state's heading takes focus.
        setUnavailable(true); toast.notify(text.unavailable, "error"); markFocusRecovery(); router.refresh(); return;
      }
      if (!response.ok) { toast.notify(response.status === 429 ? text.rate : text.failed, "error"); return; }
      const result = savedReply(await response.json());
      if (pending.current !== controller) return;
      if (result.saved !== desired) throw new Error("Unconfirmed save state");
      setSaved(result.saved);
      toast.notify(result.saved ? text.saved : text.removed, "success");
    } catch { if (pending.current === controller) toast.notify(text.failed, "error"); }
    finally { clearTimeout(timeout); if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }

  return (
    <Button
      variant="ghost" size="compact" className={styles.save} icon={<BookmarkIcon size={18} filled={saved} />}
      aria-pressed={saved} aria-describedby={describedBy} pending={busy} disabled={!hydrated} aria-disabled={unavailable || undefined}
      onClick={() => void toggle()} data-save=""
    >
      {text.save}
    </Button>
  );
}
