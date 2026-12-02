"use client";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/locales";
import { settingsText } from "@/i18n/settings";
import { useHydrated } from "@/app/use-hydrated";
import { Card } from "@/ui/components/card";
import { ChoiceField } from "@/ui/components/field";
import type { Theme } from "@/ui/theme";
import { applyThemeChoice, explicitTheme, subscribeToThemeAttribute } from "@/ui/theme-choice";
import styles from "./profile.module.css";

type ThemeChoiceValue = Theme | "system";

const currentChoice = (): ThemeChoiceValue => explicitTheme() ?? "system";

/**
 * System / Light / Dark (owner, 2026-12-01). Applies at once and is stored in
 * the same `theme` cookie as the header toggle; System removes the cookie.
 */
export function ThemeChoice({ locale, serverTheme }: { locale: Locale; serverTheme: Theme | null }) {
  const text = settingsText[locale], hydrated = useHydrated();
  const choice = useSyncExternalStore(subscribeToThemeAttribute, currentChoice, () => serverTheme ?? "system");
  const options = [
    { value: "system", label: text.themeSystem },
    { value: "light", label: text.themeLight },
    { value: "dark", label: text.themeDark },
  ] as const;
  return (
    <Card as="section" padded={false} className={styles.section} aria-labelledby="theme-heading">
      <h2 id="theme-heading" className={styles.sectionHeading}>{text.theme}</h2>
      <p id="theme-hint" className={styles.hint}>{text.themeHint}</p>
      <div role="radiogroup" aria-labelledby="theme-heading" aria-describedby="theme-hint" className={styles.choices}>
        {options.map(({ value, label }) => (
          <ChoiceField
            key={value} type="radio" name="theme" value={value} label={label}
            checked={choice === value} disabled={!hydrated} onChange={() => applyThemeChoice(value === "system" ? null : value)}
          />
        ))}
      </div>
    </Card>
  );
}
