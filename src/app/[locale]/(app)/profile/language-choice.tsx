import { localeDirections, localeNames, locales, type Locale } from "@/i18n/locales";
import { settingsText } from "@/i18n/settings";
import { ButtonLink } from "@/ui/components/button";
import { Card } from "@/ui/components/card";
import { CheckIcon } from "@/ui/icons";
import { FocusFromHash } from "./focus-from-hash";
import styles from "./profile.module.css";

export const languageHeadingId = "language-heading";

/**
 * Opens Profile in the chosen language (owner, 2026-12-01: nothing is stored
 * on the server; the URL decides). A full page load, so the document's
 * language and direction change with it; the fragment brings focus back here.
 */
export function LanguageChoice({ locale }: { locale: Locale }) {
  const text = settingsText[locale];
  return (
    <Card as="section" padded={false} className={styles.section} aria-labelledby={languageHeadingId}>
      <h2 id={languageHeadingId} tabIndex={-1} className={styles.sectionHeading}>{text.language}</h2>
      <p className={styles.hint}>{text.languageHint}</p>
      <ul className={styles.languages}>
        {locales.map((option) => {
          const current = option === locale;
          return (
            <li key={option}>
              <ButtonLink
                plain href={`/${option}/profile#${languageHeadingId}`}
                lang={option} hrefLang={option} dir={localeDirections[option]}
                aria-current={current ? "true" : undefined}
                variant={current ? "primary" : "secondary"}
                icon={current ? <CheckIcon size={18} /> : undefined}
              >
                {localeNames[option]}
              </ButtonLink>
            </li>
          );
        })}
      </ul>
      <FocusFromHash id={languageHeadingId} />
    </Card>
  );
}
