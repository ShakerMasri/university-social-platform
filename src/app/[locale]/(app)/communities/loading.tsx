"use client";
import { useParams } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import styles from "./communities.module.css";

// Shown inside the persistent shell while a communities page renders on the
// server. Loading files receive no params, so the locale comes from the URL.
export default function CommunitiesLoading() {
  const value = useParams<{ locale: string }>().locale;
  const locale = isLocale(value) ? value : "en";
  return (
    <div className={styles.page}>
      <SkeletonGroup label={communityText[locale].loadingPage}>
        <Skeleton blockSize="2.25rem" inlineSize="45%" />
        <Skeleton blockSize="3rem" />
        {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} blockSize="6rem" />)}
      </SkeletonGroup>
    </div>
  );
}
