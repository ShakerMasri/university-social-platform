import type { Locale } from "./locales";

// Profile and settings page: the theme and language sections.
export const settingsText = {
  en: {
    theme: "Theme",
    themeHint: "Saved in this browser.",
    themeSystem: "Match my device",
    themeLight: "Light",
    themeDark: "Dark",
    language: "Language",
    languageHint: "Opens this page in the language you choose.",
  },
  ar: {
    theme: "المظهر",
    themeHint: "يُحفظ في هذا المتصفح.",
    themeSystem: "مطابقة إعدادات جهازي",
    themeLight: "فاتح",
    themeDark: "داكن",
    language: "اللغة",
    languageHint: "تفتح هذه الصفحة باللغة التي تختارها.",
  },
} as const satisfies Record<Locale, Record<string, string>>;
