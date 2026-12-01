// Browser-side calls to the identity API. Errors become a status, never a
// thrown exception, so callers always show a message instead of failing silently.
export async function postIdentity(operation: "request" | "confirm" | "logout", data: object) {
  try {
    const response = await fetch(`/api/identity/${operation}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
    // A confirmation may name where to return after sign-in. The profile page
    // validates it again before using it; here it is only passed along.
    let next: string | undefined;
    if (operation === "confirm" && response.ok) {
      const body = await response.json().catch(() => null) as { next?: unknown } | null;
      if (typeof body?.next === "string") next = body.next;
    }
    return { ok: response.ok, status: response.status, next };
  } catch { return { ok: false, status: 503 }; }
}
