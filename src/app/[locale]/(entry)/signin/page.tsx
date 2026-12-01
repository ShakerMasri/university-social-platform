import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { isLocale } from "@/i18n/locales";
import { identityText } from "@/i18n/identity";
import { requireLocalIdentity } from "@/server/identity/local";
import { SignInForm } from "@/app/[locale]/identity-forms";
import { safeReturnPath } from "@/server/identity/return-path";

export const dynamic = "force-dynamic";
export default async function SignIn({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Where to return after sign-in; anything unsafe is dropped (normal landing page).
  const returnTo = safeReturnPath((await searchParams).next) ?? undefined;
  let enabled = false, preview = false;
  try { const { context } = requireLocalIdentity(await headers()); enabled = true; preview = context.mode === "preview"; } catch { /* Deliberately disabled outside the owned harness. */ }
  return <>{enabled ? <SignInForm locale={locale} preview={preview} returnTo={returnTo} /> : <><h1>{identityText[locale].signIn}</h1><p>{identityText[locale].disabled}</p></>}</>;
}
