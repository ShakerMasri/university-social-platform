"use client";
import { useSyncExternalStore } from "react";
import { useHydrated } from "@/app/use-hydrated";
import { MoonIcon, SunIcon } from "../icons";
import type { Theme } from "../theme";
import { applyThemeChoice, explicitTheme, subscribeToThemeAttribute } from "../theme-choice";
import { IconButton } from "./button";
import styles from "./theme-toggle.module.css";

const darkQuery = "(prefers-color-scheme: dark)";

function effectiveTheme(): Theme {
  return explicitTheme() ?? (window.matchMedia(darkQuery).matches ? "dark" : "light");
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(darkQuery);
  media.addEventListener("change", onChange);
  const stopObserving = subscribeToThemeAttribute(onChange);
  return () => {
    media.removeEventListener("change", onChange);
    stopObserving();
  };
}

/**
 * Header theme switch: a toggle button "Dark theme" (aria-pressed when dark).
 * The default follows the system; a click stores an explicit choice in the
 * `theme` cookie, which the server layout reads on the next request.
 */
export function ThemeToggle({ label, serverTheme }: {
  /** Accessible name, for example "Dark theme". */
  label: string;
  /** The cookie value the server rendered with, or null when following the system. */
  serverTheme: Theme | null;
}) {
  const hydrated = useHydrated();
  const theme = useSyncExternalStore(subscribe, effectiveTheme, () => serverTheme ?? "light");

  function toggle() {
    applyThemeChoice(effectiveTheme() === "dark" ? "light" : "dark");
  }

  return (
    <IconButton
      label={label}
      pressed={theme === "dark"}
      disabled={!hydrated}
      onClick={toggle}
      icon={<span className={styles.icons}><MoonIcon className={styles.moon} /><SunIcon className={styles.sun} /></span>}
    />
  );
}
