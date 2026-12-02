"use client";
import { useParams } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { peopleText } from "@/i18n/people";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import styles from "./person.module.css";

// Shown inside the persistent shell while the server reads the profile.
// Loading files receive no params, so the locale comes from the URL.
export default function PersonLoading() {
  const value = useParams<{ locale: string }>().locale;
  const locale = isLocale(value) ? value : "en";
  return (
    <div className={styles.page}>
      <SkeletonGroup label={peopleText[locale].loadingProfile}>
        <Skeleton blockSize="7rem" />
        <Skeleton blockSize="12rem" />
      </SkeletonGroup>
    </div>
  );
}
