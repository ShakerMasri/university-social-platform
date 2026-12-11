import { test, type Locator, type Page } from "@playwright/test";
import { communityText } from "../../src/i18n/communities";
import { dictionaries } from "../../src/i18n/dictionaries";
import { identityText } from "../../src/i18n/identity";
import type { Locale } from "../../src/i18n/locales";
import { messagingText } from "../../src/i18n/messaging";
import { shellText } from "../../src/i18n/shell";
import { auditPage, settle, useTheme, variants, type AuditTarget, type ExpectedControl, type Variant } from "./accessibility-audit";

// Stage 8 checkpoint (b), the page-table rows that need no database: 1, 31
// and 32 run in `npm run test:e2e` (CI) and in the identity main group; 34–36
// exist only in `test:e2e`, where synthetic identity is off. Report mode in
// (b1): see accessibility-audit.ts.
//
// No trace: a failure trace would hold the injected axe-core source, which is
// MPL-2.0 (THIRD-PARTY-NOTICES.md); the JSON summaries and ARIA snapshots in
// the test output are the record.
test.use({ trace: "off" });

const databaseLessRun = process.env.M2_IDENTITY_E2E !== "1";
type PublicRow = {
  row: string; title: string; variants: readonly Variant[]; lang?: Locale;
  path: (locale: Locale) => string;
  ready: (page: Page, locale: Locale) => Locator;
  landmarks: AuditTarget["landmarks"];
  controls: (locale: Locale) => ExpectedControl[];
  databaseLessOnly?: boolean;
};
const signedOut = { banner: true, navigation: false };
const rows: PublicRow[] = [
  {
    row: "01", title: "Landing (anonymous)", variants, path: locale => `/${locale}`, landmarks: signedOut,
    ready: (page, locale) => page.getByRole("heading", { level: 1, name: dictionaries[locale].heading, exact: true }),
    controls: locale => [
      { role: "heading", level: 1, name: dictionaries[locale].heading },
      { role: "link", name: shellText[locale].landingSignIn },
      { role: "link", name: shellText[locale].signIn },
    ],
  },
  {
    row: "31", title: "404 (anonymous)", variants, path: locale => `/${locale}/no-such-page`, landmarks: signedOut,
    ready: (page, locale) => page.getByRole("link", { name: shellText[locale].backHome, exact: true }),
    controls: locale => [
      { role: "heading", level: 1, name: "404" },
      { role: "heading", name: shellText[locale].notFoundTitle },
      { role: "link", name: shellText[locale].backHome },
    ],
  },
  {
    // An unsupported locale: one bilingual page in the English layout, light and dark only.
    row: "32", title: "global 404, bilingual (anonymous; light and dark only)",
    variants: variants.filter(variant => variant.locale === "en"), lang: "en",
    path: () => "/fr", landmarks: { banner: false, navigation: false },
    ready: page => page.getByRole("heading", { level: 1, name: "404", exact: true }),
    controls: () => [
      { role: "heading", level: 1, name: "404" },
      { role: "link", name: shellText.en.backHome },
      { role: "link", name: shellText.ar.backHome },
    ],
  },
  {
    row: "34", title: "Sign in with sign-in off (test:e2e only)", variants, databaseLessOnly: true,
    path: locale => `/${locale}/signin`, landmarks: signedOut,
    ready: (page, locale) => page.getByRole("heading", { level: 1, name: identityText[locale].signIn, exact: true }),
    controls: locale => [{ role: "heading", level: 1, name: identityText[locale].signIn }],
  },
  {
    row: "35", title: "Messages page-load failure, signed-out layout (test:e2e only)", variants, databaseLessOnly: true,
    path: locale => `/${locale}/messages`, landmarks: signedOut,
    ready: (page, locale) => page.getByRole("main").getByRole("heading", { name: messagingText[locale].failed, exact: true }),
    controls: locale => [
      { role: "heading", name: messagingText[locale].failed },
      { role: "link", name: shellText[locale].signIn },
    ],
  },
  {
    row: "36", title: "Communities page-load failure, signed-out layout (test:e2e only)", variants, databaseLessOnly: true,
    path: locale => `/${locale}/communities`, landmarks: signedOut,
    ready: (page, locale) => page.getByRole("main").getByRole("heading", { name: communityText[locale].listFailed, exact: true }),
    controls: locale => [
      { role: "heading", name: communityText[locale].listFailed },
      { role: "link", name: shellText[locale].signIn },
    ],
  },
];

for (const row of rows) {
  test(`accessibility row ${row.row}: ${row.title}`, async ({ context, page }, testInfo) => {
    test.skip(Boolean(row.databaseLessOnly) && !databaseLessRun, "Only the run without a database shows this state; here the URL shows real content");
    test.setTimeout(90_000);
    for (const variant of row.variants) {
      await useTheme(context, variant.theme);
      await page.goto(row.path(variant.locale));
      await settle(page, row.ready(page, variant.locale));
      await auditPage(page, testInfo, { row: row.row, variant, lang: row.lang, landmarks: row.landmarks, controls: row.controls(variant.locale) });
    }
  });
}
