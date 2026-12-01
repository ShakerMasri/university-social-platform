"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { shellText } from "@/i18n/shell";
import { uiText } from "@/i18n/ui";
import { Dialog } from "@/ui/components/dialog";
import styles from "./shell.module.css";

/**
 * The mobile More sheet (decision 5): Saved, then Profile and settings.
 * Loaded on first press of More. It stays
 * mounted afterwards, so the dialog returns focus to More when it closes.
 */
export default function MoreDialog({ locale, open, onClose }: { locale: Locale; open: boolean; onClose: () => void }) {
  const text = shellText[locale], pathname = usePathname();
  return (
    <Dialog open={open} onClose={onClose} title={text.moreTitle} closeLabel={uiText[locale].close}>
      <ul className={styles.moreList}>
        <li><Link prefetch={false} href={`/${locale}/saved`} aria-current={pathname === `/${locale}/saved` ? "page" : undefined}
          className={styles.moreLink} onClick={onClose}>{text.saved}</Link></li>
        <li><Link prefetch={false} href={`/${locale}/profile`} className={styles.moreLink} onClick={onClose}>{text.profileSettings}</Link></li>
      </ul>
    </Dialog>
  );
}
