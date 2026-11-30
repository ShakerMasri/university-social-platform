import type { Locale } from "./locales";

type ShareText = { share: string; copyLink: string; shareVia: string; copied: string; copiedPrivate: string; copyFailed: string;
  privateNote: string; shareFailed: string; fallbackTitle: string; fallbackBody: string; linkLabel: string };

export const shareText: Record<Locale, ShareText> = {
  en: {
    share: "Share", copyLink: "Copy link", shareVia: "Share via…", copied: "Link copied.",
    copiedPrivate: "Link copied. Only members can open this link.", copyFailed: "The link couldn't be copied. Try again.", privateNote: "Only members can open this link.",
    shareFailed: "Sharing couldn't open. Use Copy link instead.", fallbackTitle: "Copy this link",
    fallbackBody: "Your browser didn't allow copying. The link is selected: copy it from the field.", linkLabel: "Link to this post",
  },
  ar: {
    share: "مشاركة", copyLink: "نسخ الرابط", shareVia: "مشاركة عبر…", copied: "تم نسخ الرابط.",
    copiedPrivate: "تم نسخ الرابط. لا يستطيع فتحه إلا الأعضاء.", copyFailed: "تعذّر نسخ الرابط. حاول مجددًا.", privateNote: "لا يستطيع فتح هذا الرابط إلا الأعضاء.",
    shareFailed: "تعذّر فتح المشاركة. استخدم «نسخ الرابط» بدلًا من ذلك.", fallbackTitle: "انسخ هذا الرابط",
    fallbackBody: "لم يسمح متصفحك بالنسخ. الرابط محدّد: انسخه من الحقل.", linkLabel: "رابط هذا المنشور",
  },
};
