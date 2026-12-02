// Browser side of the theme preference, shared by the header toggle and the
// Profile theme section so the two can never drift apart. The explicit choice
// lives on <html data-theme> (set by the server from the cookie); no attribute
// means "follow the device".
import { clearThemeCookie, themeCookie, type Theme } from "./theme";

/** The explicit choice on the page, or null when following the device. */
export function explicitTheme(): Theme | null {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : null;
}

/** Calls `onChange` whenever the explicit choice changes, from any control. */
export function subscribeToThemeAttribute(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Applies a choice at once and stores it; null removes the stored choice. */
export function applyThemeChoice(theme: Theme | null) {
  const secure = window.location.protocol === "https:";
  if (theme === null) {
    delete document.documentElement.dataset.theme;
    document.cookie = clearThemeCookie(secure);
  } else {
    document.documentElement.dataset.theme = theme;
    document.cookie = themeCookie(theme, secure);
  }
}
