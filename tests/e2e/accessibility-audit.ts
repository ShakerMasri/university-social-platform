import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { writeFileSync } from "node:fs";
import type { Locale } from "../../src/i18n/locales";
import { shellText } from "../../src/i18n/shell";
import { themeCookieName, themes, type Theme } from "../../src/ui/theme";

// Stage 8 checkpoint (b): the automated scan and the role and name check
// (Playwright's ARIA computation, in Chromium) over the page table in
// docs/plans/ui-redesign.md ("Checkpoint (b) plan"). Neither checks what a
// screen reader says; that is the NVDA pass in checkpoint (c).
//
// (b1) is report mode: every result is recorded and nothing fails. (b2)
// turns this on, after the fixes (decision B3): then a WCAG A/AA violation or
// a role and name problem fails, and a best-practice violation never does.
export const failOnFindings = false;

// Tags from axe-core's "Axe-core Tags" table, doc/API.md at v4.14.1:
// https://raw.githubusercontent.com/dequelabs/axe-core/v4.14.1/doc/API.md
// (read 2026-12-11). The table has no WCAG 2.2 Level A tag; the manual
// checklist covers those criteria. No rule is disabled or excluded.
export const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;
export const scanTags = [...wcagTags, "best-practice"] as const;

/**
 * Accepted exceptions (B3): none. An entry excuses only the elements matching
 * `target` for that rule on that page-table row; the rule still runs everywhere
 * else. Each entry needs the same entry in the plan's "Accessibility
 * exceptions" table, with the owner's decision date.
 */
type AccessibilityException = { rule: string; row: string; target: string; reason: string; decided: string };
export const accessibilityExceptions: readonly AccessibilityException[] = [];

export const origin = "http://127.0.0.1:3100";
export const locales = ["en", "ar"] as const satisfies readonly Locale[];
export type Variant = { locale: Locale; theme: Theme };
/** Every row runs in these four variants (row 32 in light and dark only). */
export const variants: readonly Variant[] = locales.flatMap(locale => themes.map(theme => ({ locale, theme })));

type AriaRole = Parameters<Page["getByRole"]>[0];
/** A control the page must show, found by role and its exact dictionary name. */
export type ExpectedControl = { role: AriaRole; name: string; level?: number };
export type AuditTarget = {
  /** Page-table row, for example "07" or "30-saved". */
  row: string;
  variant: Variant;
  /** The page language and direction; the variant's locale unless the page has none (row 32). */
  lang?: Locale;
  /** Landmarks the shell shows on this page: a banner, and the named main navigation. */
  landmarks: { banner: boolean; navigation: boolean };
  controls: readonly ExpectedControl[];
};

/** Roles that must always have a non-empty accessible name. */
const namedRoles = new Set(["link", "button", "textbox", "searchbox", "checkbox", "radio", "tab", "combobox", "menuitem", "navigation"]);
const quotedName = /^ "(?:[^"\\]|\\.)+"/;

/** Lines of a Playwright ARIA snapshot whose role needs a name and has none. */
export function unnamedInSnapshot(snapshot: string) {
  const unnamed: string[] = [];
  for (const line of snapshot.split("\n")) {
    const match = /^\s*- ([a-z]+)(.*)$/.exec(line);
    if (match && namedRoles.has(match[1]) && !quotedName.test(match[2])) unnamed.push(line.trim());
  }
  return unnamed;
}

/** Sets the theme cookie for the next navigation, as shell.spec.ts does. */
export async function useTheme(context: BrowserContext, theme: Theme) {
  await context.addCookies([{ name: themeCookieName, value: theme, url: origin, sameSite: "Lax" }]);
}

/**
 * Waits until the page is ready to measure: `ready` is shown and hydrated
 * (React has attached to it, the signal keyboard-ready.ts uses), nothing is
 * busy, and fonts and two animation frames have settled.
 */
export async function settle(page: Page, ready: Locator) {
  await expect(ready).toBeVisible();
  await expect.poll(() => ready.evaluate(node => Object.keys(node).some(key => key.startsWith("__reactFiber$")))).toBe(true);
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
}

type AxeNode = { target: unknown; html: string; failureSummary?: string };
type RuleSummary = { id: string; impact: string | null; nodes: number; elements: { target: string; html: string; failure: string | null }[] };
const clip = (value: string, length: number) => value.length > length ? `${value.slice(0, length)}…` : value;
const summarize = (results: { id: string; impact?: string | null; nodes: AxeNode[] }[]): RuleSummary[] =>
  results.map(result => ({
    id: result.id, impact: result.impact ?? null, nodes: result.nodes.length,
    elements: result.nodes.map(node => ({ target: JSON.stringify(node.target), html: clip(node.html, 300), failure: node.failureSummary ? clip(node.failureSummary, 400) : null })),
  }));
const isWcag = (tags: readonly string[]) => tags.some(tag => (wcagTags as readonly string[]).includes(tag));

// Label in Name (2.5.3) evidence for the owner's name-clarity judgement (B4): for each element the
// rule flags, what axe compared (its visible text and computed name, with the rule's own options in
// axe-core 4.14.1), the rendered text, and the name Playwright computes.
const labelInNameRule = "label-content-name-mismatch";
type AxeInPage = {
  setup(node: Document): unknown; teardown(): void;
  utils: { getNodeFromTree(node: Element): unknown };
  commons: { text: { accessibleTextVirtual(node: unknown): string; visibleVirtual(node: unknown, screenReader: boolean, noRecursing: boolean, options: object): string } };
};
async function labelInNameEvidence(page: Page, flagged: { kind: "violation" | "incomplete"; target: unknown }[]) {
  const evidence = [];
  for (const { kind, target } of flagged) {
    // Only plain document selectors; none of these pages uses frames or shadow roots.
    const selector = Array.isArray(target) && target.length === 1 && typeof target[0] === "string" ? target[0] : null;
    if (!selector) { evidence.push({ kind, target: JSON.stringify(target), measured: false }); continue; }
    const inPage = await page.evaluate(selector => {
      const axe = (window as unknown as { axe: AxeInPage }).axe;
      const element = document.querySelector(selector);
      if (!element) return null;
      axe.setup(document);
      try {
        const node = axe.utils.getNodeFromTree(element);
        return {
          axeVisibleText: axe.commons.text.visibleVirtual(node, false, false, { ignoreIconLigature: true, pixelThreshold: 0.1, occurrenceThreshold: 3 }),
          axeName: axe.commons.text.accessibleTextVirtual(node),
          renderedText: (element as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
          ariaLabel: element.getAttribute("aria-label"), ariaLabelledby: element.getAttribute("aria-labelledby"),
        };
      } finally { axe.teardown(); }
    }, selector);
    const playwright = inPage ? (await page.locator(selector).first().ariaSnapshot()).split("\n")[0].replace(/^- /, "") : null;
    evidence.push({ kind, target: selector, measured: inPage !== null, ...inPage, playwright });
  }
  return evidence;
}

async function roleAndNameProblems(page: Page, target: AuditTarget, snapshot: string) {
  const problems: string[] = [];
  const { locale } = target.variant, lang = target.lang ?? locale;
  const html = page.locator("html");
  if (await html.getAttribute("lang") !== lang) problems.push(`html lang is ${await html.getAttribute("lang")}, expected ${lang}`);
  const direction = lang === "ar" ? "rtl" : "ltr";
  if (await html.getAttribute("dir") !== direction) problems.push(`html dir is ${await html.getAttribute("dir")}, expected ${direction}`);
  const mains = await page.getByRole("main").count();
  if (mains !== 1) problems.push(`${mains} main landmarks, expected 1`);
  const banners = await page.getByRole("banner").count();
  if (banners !== (target.landmarks.banner ? 1 : 0)) problems.push(`${banners} banner landmarks, expected ${target.landmarks.banner ? 1 : 0}`);
  const navigation = await page.getByRole("navigation", { name: shellText[locale].navigation, exact: true }).count();
  if (navigation !== (target.landmarks.navigation ? 1 : 0)) problems.push(`${navigation} main navigation landmarks, expected ${target.landmarks.navigation ? 1 : 0}`);
  const headings = await page.getByRole("heading", { level: 1 }).count();
  if (headings !== 1) problems.push(`${headings} level-1 headings, expected 1`);
  for (const line of unnamedInSnapshot(snapshot)) problems.push(`no accessible name: ${line}`);
  for (const control of target.controls) {
    const found = await page.getByRole(control.role, { name: control.name, exact: true, ...(control.level ? { level: control.level } : {}) }).count();
    if (found === 0) problems.push(`missing ${control.role}${control.level ? ` level ${control.level}` : ""} named ${JSON.stringify(control.name)}`);
  }
  return problems;
}

/**
 * Scans the current page with axe and runs the role and name check, then
 * records both in the test output: a JSON summary, the ARIA snapshot and one
 * console line. Call it after `settle()` and any state the row needs.
 */
export async function auditPage(page: Page, testInfo: TestInfo, target: AuditTarget) {
  const { locale, theme } = target.variant;
  // The variant must be the one requested, or the result would be recorded under the wrong theme.
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  const snapshot = await page.locator("body").ariaSnapshot();
  const results = await new AxeBuilder({ page }).withTags([...scanTags]).analyze();
  const excused = (rule: string, targetSelector: string) =>
    accessibilityExceptions.some(entry => entry.rule === rule && entry.row === target.row && entry.target === targetSelector);
  const violations = results.violations
    .map(result => ({ ...result, nodes: result.nodes.filter(node => !excused(result.id, JSON.stringify(node.target))) }))
    .filter(result => result.nodes.length > 0);
  const summary = {
    row: target.row, locale, theme, path: new URL(page.url()).pathname + new URL(page.url()).search,
    axeCore: results.testEngine.version, measuredAt: results.timestamp,
    // Rules that ran and passed, and rules with nothing to check: evidence that the scan ran.
    passedRules: results.passes.length, inapplicableRules: results.inapplicable.length,
    wcag: summarize(violations.filter(result => isWcag(result.tags))),
    bestPractice: summarize(violations.filter(result => !isWcag(result.tags))),
    incomplete: summarize(results.incomplete),
    roleAndName: await roleAndNameProblems(page, target, snapshot),
    labelInName: await labelInNameEvidence(page, [
      ...violations.filter(result => result.id === labelInNameRule).flatMap(result => result.nodes.map(node => ({ kind: "violation" as const, target: node.target }))),
      ...results.incomplete.filter(result => result.id === labelInNameRule).flatMap(result => result.nodes.map(node => ({ kind: "incomplete" as const, target: node.target }))),
    ]),
  };
  const name = `accessibility-row${target.row}-${locale}-${theme}`;
  writeFileSync(testInfo.outputPath(`${name}.json`), JSON.stringify(summary, null, 2) + "\n");
  writeFileSync(testInfo.outputPath(`${name}.aria.yml`), snapshot + "\n");
  await testInfo.attach(`${name}.json`, { path: testInfo.outputPath(`${name}.json`), contentType: "application/json" });
  await testInfo.attach(`${name}.aria.yml`, { path: testInfo.outputPath(`${name}.aria.yml`), contentType: "text/yaml" });
  const ids = (rules: RuleSummary[]) => rules.length ? ` (${rules.map(rule => `${rule.id}×${rule.nodes}`).join(", ")})` : "";
  console.log(`[accessibility] row ${target.row} ${locale} ${theme}: WCAG ${summary.wcag.length}${ids(summary.wcag)}; best-practice ${summary.bestPractice.length}${ids(summary.bestPractice)}; incomplete ${summary.incomplete.length}${ids(summary.incomplete)}; role and name ${summary.roleAndName.length}${summary.roleAndName.length ? ` (${summary.roleAndName.join("; ")})` : ""}`);
  if (failOnFindings) {
    expect.soft(summary.wcag, `WCAG A/AA violations on row ${target.row} (${locale}, ${theme})`).toEqual([]);
    expect.soft(summary.roleAndName, `role and name problems on row ${target.row} (${locale}, ${theme})`).toEqual([]);
  }
  return summary;
}
