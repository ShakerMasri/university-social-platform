import type { Locale } from "@/i18n/locales";
import { notificationText } from "@/i18n/notifications";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import { ByLocale } from "@/app/[locale]/shell/by-locale";

// Shown while the notifications page renders after navigation. Loading files
// receive no params, so a tiny client switch picks the language.
function NotificationsLoading({ locale }: { locale: Locale }) {
  return (
    <SkeletonGroup label={notificationText[locale].loading}>
      <Skeleton shape="text" inlineSize="30%" />
      <Skeleton blockSize="2.5rem" />
      {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} blockSize="4.5rem" />)}
    </SkeletonGroup>
  );
}

export default function Loading() {
  return <ByLocale en={<NotificationsLoading locale="en" />} ar={<NotificationsLoading locale="ar" />} other={null} />;
}
