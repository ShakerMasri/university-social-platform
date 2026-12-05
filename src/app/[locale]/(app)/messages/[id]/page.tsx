import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { communityId } from "@/server/communities/policy";
import { messagingGate } from "../gate";
import { MessageThread } from "../thread";

export const dynamic = "force-dynamic";

export default async function Conversation({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params; if (!isLocale(locale)) notFound();
  let conversationId: string;
  try { conversationId = communityId(id); } catch { notFound(); }
  const { scope, denied } = await messagingGate(locale, `/${locale}/messages/${id}`);
  if (denied || !scope) return denied;
  // A fresh key on each server render remounts the thread and refetches it.
  return <MessageThread key={randomUUID()} locale={locale} id={conversationId} scope={scope} />;
}
