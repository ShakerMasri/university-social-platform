import { expect, type Locator } from "@playwright/test";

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
