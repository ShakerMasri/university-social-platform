"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import type { MembershipAction } from "@/server/communities/policy";
import { useHydrated } from "@/app/use-hydrated";
import { Button, type ButtonVariant } from "@/ui/components/button";
import { useToast } from "@/ui/components/toast";
import { markFocusRecovery } from "../focus-recovery";

const requestTimeoutMs = 15_000;

/** What a membership change is called on its button, and what is announced after it. */
function wording(locale: Locale, action: MembershipAction, visibility: "PUBLIC" | "PRIVATE" | undefined, pending: boolean) {
  const text = communityText[locale];
  switch (action) {
    case "join": return visibility === "PRIVATE" ? { label: text.request, done: text.requestedDone } : { label: text.join, done: text.joinedDone };
    case "leave": return pending ? { label: text.cancel, done: text.cancelledDone } : { label: text.leave, done: text.leftDone };
    case "approve": return { label: text.approve, done: text.approvedDone };
    case "remove": return pending ? { label: text.reject, done: text.rejectedDone } : { label: text.remove, done: text.removedDone };
  }
}

/**
 * One membership action (join, request, leave, cancel, approve, reject,
 * remove) through the unchanged memberships API; the server decides whether
 * it is allowed. The result is announced through the shared toast regions,
 * then the page re-renders from the server.
 *
 * `focusAfter`: the id of an element to focus on success, for actions that
 * remove this button (approve, reject, remove, or a request that becomes
 * "Request pending"), so focus is not lost.
 * `subject`: extra words in the accessible name (the member's user id), so
 * several rows with the same name stay distinguishable.
 */
export function MembershipButton({ locale, communityId, action, visibility, pending = false, userId, subject, focusAfter, variant }: {
  locale: Locale; communityId: string; action: MembershipAction;
  visibility?: "PUBLIC" | "PRIVATE"; pending?: boolean; userId?: string; subject?: string; focusAfter?: string; variant?: ButtonVariant;
}) {
  const text = communityText[locale], router = useRouter(), hydrated = useHydrated(), { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const { label, done } = wording(locale, action, visibility, pending);

  async function change() {
    if (busy) return;
    setBusy(true);
    let status = 503;
    try {
      const response = await fetch(`/api/communities/${communityId}/memberships`, {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ action, ...(userId ? { userId } : {}) }), signal: AbortSignal.timeout(requestTimeoutMs),
      });
      status = response.status;
    } catch { /* No answer: reported below as a failure; the page re-renders to show the real state. */ }
    setBusy(false);
    if (status >= 200 && status < 300) {
      notify(done, "success");
      if (focusAfter) document.getElementById(focusAfter)?.focus();
    } else {
      notify(status === 429 ? text.rate : text.failed, "error");
    }
    // Either way, show what the server now says (a failure may mean access changed).
    // If that removes this button (for example "no access" after leaving), the new state takes focus.
    markFocusRecovery();
    router.refresh();
  }

  return (
    <Button variant={variant ?? (action === "join" || action === "approve" ? "primary" : "secondary")} size="compact"
      pending={busy} disabled={!hydrated} onClick={() => void change()}
      aria-label={subject ? `${label} · ${subject}` : undefined}>
      {busy ? text.busy : label}
    </Button>
  );
}
