import { expect, type Locator, type Page, type Route } from "@playwright/test";

// Keyboard use of a control that the server renders disabled until React has
// hydrated it (`useHydrated` in src/app/use-hydrated.ts). `click()` waits for
// an enabled element on its own; `focus()` followed by a key press does not,
// and pressing too early silently does nothing (the cause of the earlier feed
// composer and notification Open failures). These helpers wait for the real
// readiness signal, the control becoming enabled, never a fixed delay.
//
// Only meaningful for hydration-gated controls. Links and plain HTML form
// controls work without hydration and need no wait.

/** Waits until the control is enabled (hydrated), then focuses it. */
export async function focusWhenReady(control: Locator) {
  await expect(control).toBeEnabled();
  await control.focus();
  await expect(control).toBeFocused();
}

/** Waits until the control is enabled (hydrated), focuses it and presses `key`. */
export async function pressWhenReady(control: Locator, key = "Enter") {
  await focusWhenReady(control);
  await control.page().keyboard.press(key);
}

/**
 * Opens `url` with the page's JavaScript held back, so the server HTML is
 * shown but React has not hydrated it yet: what a keyboard user sees on a
 * slow connection. Returns `hydrate(ready)`, which lets the scripts load,
 * waits until React has hydrated `ready` and then for two animation frames,
 * so effects that move focus one frame after hydration (DiscussionFocus)
 * have had their chance. Pick `ready` inside the page segment whose effects
 * matter: a page in its own Suspense boundary (a route with loading.tsx) can
 * hydrate after the shell.
 */
export async function openBeforeHydration(page: Page, url: string) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  // Scripts only: stylesheets live in the same folder, and holding them would stop the page painting.
  const chunks = (url: URL) => url.pathname.startsWith("/_next/static/chunks/") && url.pathname.endsWith(".js");
  const hold = async (route: Route) => { await held; await route.continue(); };
  await page.route(chunks, hold);
  // Next's scripts are deferred, so DOMContentLoaded waits for them: wait
  // only for the response here; locators wait for the server HTML they need.
  await page.goto(url, { waitUntil: "commit" });
  return async (ready: Locator) => {
    release();
    // Hydrated: React has attached its fiber to the element (the readiness
    // signal for any element, not only controls that are disabled until then).
    await expect.poll(() => ready.evaluate(node => Object.keys(node).some(key => key.startsWith("__reactFiber$")))).toBe(true);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.unroute(chunks, hold);
  };
}
