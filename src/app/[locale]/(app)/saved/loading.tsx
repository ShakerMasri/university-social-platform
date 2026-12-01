import type { Locale } from "@/i18n/locales";
import { savedListText } from "@/i18n/saved";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import { ByLocale } from "@/app/[locale]/shell/by-locale";

// Shown while the Saved page renders after navigation. Loading files receive
// no params, so a tiny client switch picks the language.
function SavedLoading({ locale }: { locale: Locale }) {
  return (
    <SkeletonGroup label={savedListText[locale].loading}>
      <Skeleton shape="text" inlineSize="30%" />
      <Skeleton blockSize="12rem" />
      <Skeleton blockSize="12rem" />
    </SkeletonGroup>
  );
}

export default function Loading() {
  return <ByLocale en={<SavedLoading locale="en" />} ar={<SavedLoading locale="ar" />} other={null} />;
}
