import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { EmptyState } from "@/ui/components/state";
import { MessageIcon } from "@/ui/icons";
import { messagingGate } from "./gate";

export const dynamic = "force-dynamic";

/** No conversation open: wide screens show a hint beside the inbox. */
export default async function Messages({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; if (!isLocale(locale)) notFound();
  const { denied } = await messagingGate(locale, `/${locale}/messages`);
  if (denied) return denied;
  return <EmptyState icon={<MessageIcon size={24} />} title={messagingText[locale].choose} />;
}
