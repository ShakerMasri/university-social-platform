"use client";
import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/locales";
import { shareText } from "@/i18n/share";
import { Menu, type MenuItem } from "@/ui/components/menu";
import { useToast } from "@/ui/components/toast";
import { ShareIcon } from "@/ui/icons";
import { postShareUrl } from "@/ui/share-url";
import styles from "./share-menu.module.css";

// Loaded only when the clipboard is refused.
const ShareFallback = lazy(() => import("./share-fallback"));

const noSubscription = () => () => {};
// Checked in the browser only; the server snapshot keeps the first render
// identical to the server's, so there is no hydration mismatch.
function webShareAvailable() {
  if (typeof navigator.share !== "function") return false;
  return typeof navigator.canShare !== "function" || navigator.canShare({ url: window.location.origin });
}

/**
 * Share on a post (plan C2): Copy link and, where the system share sheet
 * exists, "Share via…". Both use only the post's canonical address
 * (`postShareUrl`): the share sheet gets the URL and nothing else, never the
 * title or text, so no private content reaches other apps. A private post
 * says that only members can open the link. Sharing grants no access.
 */
export function ShareMenu({ locale, communityId, postId, communityPrivate, describedBy }: {
  locale: Locale; communityId: string; postId: string; communityPrivate: boolean;
  /** Id of the post title, so each card's Share button is distinct. */
  describedBy: string;
}) {
  const text = shareText[locale];
  const toast = useToast();
  const webShare = useSyncExternalStore(noSubscription, webShareAvailable, () => false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const link = () => postShareUrl(window.location.origin, locale, communityId, postId);

  async function copyLink() {
    let url: string;
    try { url = link(); }
    catch { toast.notify(text.copyFailed, "error"); return; } // A malformed post: nothing to copy.
    try {
      if (typeof navigator.clipboard?.writeText !== "function") throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
    } catch {
      // Refused or unavailable: show the link to copy by hand instead.
      setFallbackUrl(url);
      return;
    }
    toast.notify(communityPrivate ? text.copiedPrivate : text.copied, "success");
  }
  async function shareVia() {
    try {
      await navigator.share({ url: link() });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.notify(text.shareFailed, "error");
    }
  }

  const items: MenuItem[] = [
    { kind: "action", label: text.copyLink, onSelect: () => void copyLink() },
    ...(webShare ? [{ kind: "action" as const, label: text.shareVia, onSelect: () => void shareVia() }] : []),
  ];
  return (
    <div className={styles.share}>
      <Menu
        label={text.share} icon={<ShareIcon size={18} />} showLabel size="compact" align="end"
        describedBy={describedBy} note={communityPrivate ? text.privateNote : undefined} items={items}
      />
      {fallbackUrl && (
        <Suspense fallback={null}>
          <ShareFallback locale={locale} url={fallbackUrl} onClose={() => setFallbackUrl(null)} />
        </Suspense>
      )}
    </div>
  );
}
