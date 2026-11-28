import type { Locale } from "./locales";

// Strings used by the shared UI components in src/ui. Page-specific text stays
// in its feature dictionary.
export const uiText = {
  en: {
    close: "Close",
    dismiss: "Dismiss",
    retry: "Try again",
    darkTheme: "Dark theme",
    notifications: "Notifications",
    moreActions: "More actions",
    // The "no access" state (approved wording, plan Stage 2; do not change).
    deniedTitle: "You don't have access",
    deniedBody: "This page is private, or your access has changed. If you think you should have access, ask the person who shared the link.",
    deniedBack: "Go to Communities",
  },
  ar: {
    close: "إغلاق",
    dismiss: "تجاهل",
    retry: "حاول مجددًا",
    darkTheme: "المظهر الداكن",
    notifications: "الإشعارات",
    moreActions: "إجراءات أخرى",
    deniedTitle: "لا تملك صلاحية الوصول",
    deniedBody: "هذه الصفحة خاصة، أو أن صلاحية وصولك تغيرت. إن كنت تعتقد أنه يحق لك الوصول، فاسأل من شارك الرابط معك.",
    deniedBack: "الذهاب إلى المجتمعات",
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type UiText = (typeof uiText)[Locale];
