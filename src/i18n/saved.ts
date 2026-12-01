import type { Locale } from "./locales";
import type { FeedListText } from "./feed";

// Save toggle (post cards and the post page) and the /saved page (plan C3).
export const saveText = {
  en: {
    save: "Save", saved: "Saved.", removed: "Removed from Saved.",
    failed: "That didn't go through. Try again.", rate: "Too many save attempts. Try again later.",
    unavailable: "You can no longer open this post.",
  },
  ar: {
    save: "حفظ", saved: "تم الحفظ.", removed: "أُزيل من المحفوظات.",
    failed: "لم تكتمل العملية. حاول مجددًا.", rate: "محاولات حفظ كثيرة. حاول لاحقًا.",
    unavailable: "لم يعد بإمكانك فتح هذا المنشور.",
  },
} satisfies Record<Locale, Record<string, string>>;

// The saved list reuses the feed list: these replace its general texts.
export const savedListText = {
  en: {
    title: "Saved", hiddenOnly: "Some saved posts can't be shown right now because you can no longer open them. Continue to the next saved posts.", results: "Saved posts", loading: "Loading your saved posts…", empty: "Nothing saved yet. Use Save on a post to keep it here.",
    discover: "Go to Home", next: "Next saved posts", refresh: "Refresh saved posts", retry: "Retry", end: "You have reached the end of your saved posts.",
    failed: "Your saved posts could not be loaded. Please retry.", rate: "Too many requests. Please try again later.",
    restart: "Your saved posts have changed. Refresh to continue.",
    unavailable: "Your saved posts are unavailable. Reopen the page to check your access.", reopen: "Reopen saved posts",
    paused: "Refresh to check your current access and load your saved posts.",
  },
  ar: {
    title: "المحفوظات", hiddenOnly: "لا يمكن عرض بعض المنشورات المحفوظة الآن لأنه لم يعد بإمكانك فتحها. تابع إلى المحفوظات التالية.", results: "المنشورات المحفوظة", loading: "جارٍ تحميل المنشورات المحفوظة…", empty: "لا توجد محفوظات بعد. استخدم «حفظ» على أي منشور لتجده هنا.",
    discover: "اذهب إلى الرئيسية", next: "المحفوظات التالية", refresh: "تحديث المحفوظات", retry: "إعادة المحاولة", end: "وصلت إلى نهاية المحفوظات.",
    failed: "تعذر تحميل المنشورات المحفوظة. أعد المحاولة.", rate: "طلبات كثيرة. حاول لاحقًا.",
    restart: "تغيرت محفوظاتك. حدّث الصفحة للمتابعة.",
    unavailable: "المحفوظات غير متاحة. أعد فتح الصفحة للتحقق من صلاحياتك.", reopen: "أعد فتح المحفوظات",
    paused: "حدّث الصفحة للتحقق من صلاحياتك الحالية وتحميل المحفوظات.",
  },
} satisfies Record<Locale, FeedListText & { title: string; hiddenOnly: string }>;
