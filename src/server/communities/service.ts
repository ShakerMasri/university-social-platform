import "server-only";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { sessionInTransaction } from "../identity/service.ts";
import { consumeUserAttempt } from "../identity/attempt-budget.ts";
import { digest } from "../identity/policy.ts";
import { listReadTime } from "./clock.ts";
import { communityId, communityInput, communityPageSize, membershipInput, membershipLimit } from "./policy.ts";

export class CommunityError extends Error {
  readonly status: 401 | 403 | 404 | 409 | 429;
  constructor(status: 401 | 403 | 404 | 409 | 429) { super("Community operation unavailable"); this.status = status; }
}
type Transaction = Prisma.TransactionClient;
export type MembershipStatusFilter = "PENDING" | "MEMBER";
async function actor(tx: Transaction, token: unknown, requireProfile = false) {
  const access = await sessionInTransaction(tx, token);
  if (!access) throw new CommunityError(401);
  if (requireProfile && !access.session.user.profile) throw new CommunityError(403);
  return access.session.userId;
}
export function authorized<T>(db: PrismaClient, token: unknown, run: (tx: Transaction, userId: string) => Promise<T>, requireProfile = false,
  options?: { timeout: number }) {
  return db.$transaction(async (tx) => {
    const userId = await actor(tx, token, requireProfile);
    const result = await run(tx, userId);
    // Session revocation waits for our row lock; expiry can advance while a
    // community lock is awaited. Recheck database time before committing/delivery.
    await actor(tx, token, requireProfile);
    return result;
  }, options);
}
export async function mutating<T>(db: PrismaClient, token: unknown, run: (tx: Transaction, userId: string) => Promise<T>, requireProfile = false, budget = "m3-community-write") {
  await reserveAttempt(db, token, budget, requireProfile);
  return authorized(db, token, run, requireProfile);
}
export async function reserveAttempt(db: PrismaClient, token: unknown, budget: string, requireProfile = false) {
  // Reserve attempts separately: a rejected write cannot roll back its budget.
  // Reuse the existing bounded counter table under a disjoint opaque user key.
  const allowed = await authorized(db, token, (tx, userId) => consumeUserAttempt(tx, userId, budget), requireProfile);
  if (!allowed) throw new CommunityError(429);
}
async function lockedCommunity(tx: Transaction, id: string, write: boolean) {
  // Prisma 7 has no row-lock query option. Transaction-scoped advisory locks
  // serialize membership writes against reads without granting Community UPDATE.
  // Parameters are bound; a hash collision only serializes unrelated spaces.
  if (write) await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}::text, 0))::text`;
  else await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${id}::text, 0))::text`;
  const community = await tx.community.findUnique({ where: { id } });
  if (!community) throw new CommunityError(404);
  return community;
}

export function createCommunity(db: PrismaClient, token: unknown, input: Record<string, unknown>) {
  const { requestId, ...data } = communityInput(input);
  return mutating(db, token, async (tx, ownerId) => {
    // A per-user advisory lock enforces the local resource cap across sessions.
    // It also serializes this user's retries, so a repeated key always finds
    // the first request's community here, never a duplicate-key error.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`community-budget:${ownerId}`}::text, 0))::text`;
    // The retry key is scoped to the signed-in creator (as posts do): another
    // user's identical key gives a different digest and never finds this row.
    // Checked before the caps, so a retry of a saved create is not refused.
    const submissionKey = requestId ? digest(`community-create:${ownerId}:${requestId}`) : null;
    if (submissionKey) {
      const existing = await tx.community.findUnique({ where: { submissionKey }, select: { id: true, ownerId: true, name: true, description: true, visibility: true } });
      if (existing) {
        if (existing.ownerId !== ownerId || existing.name !== data.name || existing.description !== data.description ||
            existing.visibility !== data.visibility) throw new CommunityError(409);
        return { id: existing.id };
      }
    }
    if (await tx.community.count({ where: { ownerId } }) >= 50) throw new CommunityError(429);
    if (await tx.communityMembership.count({ where: { userId: ownerId } }) >= membershipLimit) throw new CommunityError(429);
    // The owner's join time is on the database clock, like every other join
    // (P3-11; communities/clock.ts): it bounds the owner's "N new".
    const joinedAt = new Date(await listReadTime(tx));
    const community = await tx.community.create({ data: { ...data, ownerId, submissionKey,
      memberships: { create: { userId: ownerId, status: "MEMBER", createdAt: joinedAt } } }, select: { id: true } });
    return community;
  }, true);
}

/**
 * The only query and mapping for Discover's projection: name, description,
 * visibility and the viewer's own role and membership; never member counts,
 * identities or owner ids. Used by Discover and by the single-community
 * summary, always inside `authorized` (a signed-in viewer).
 */
async function discoveryRows(tx: Transaction, userId: string, query: Pick<Prisma.CommunityFindManyArgs, "where" | "orderBy" | "take">) {
  const rows = await tx.community.findMany({ ...query,
    select: { id: true, name: true, description: true, visibility: true, ownerId: true,
      memberships: { where: { userId }, select: { status: true } } } });
  return rows.map(({ ownerId, memberships, ...community }) => ({ ...community,
    isOwner: ownerId === userId, membership: memberships[0]?.status ?? null }));
}

type DiscoveryItem = Awaited<ReturnType<typeof discoveryRows>>[number];

export function discoverCommunities(db: PrismaClient, token: unknown, cursor?: unknown) {
  const after = cursor === undefined ? undefined : communityId(cursor);
  return authorized(db, token, async (tx, userId) => {
    // Newest first, id as the tie-break (owner decision B3, 2026-11-28). The
    // cursor stays a community id; its creation time is read here. Every
    // community is listed, exactly as before; only the order changed.
    let where: Prisma.CommunityWhereInput | undefined;
    if (after) {
      const anchor = await tx.community.findUnique({ where: { id: after }, select: { createdAt: true } });
      if (!anchor) throw new CommunityError(404);
      where = { OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: after } }] };
    }
    const rows = await discoveryRows(tx, userId, { where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: communityPageSize + 1 });
    const items = rows.slice(0, communityPageSize);
    return { items, next: rows.length > communityPageSize ? items.at(-1)!.id : null,
      canCreate: Boolean(await tx.profile.findUnique({ where: { userId }, select: { userId: true } })) };
  });
}

/**
 * The viewer's own MEMBER communities, for the Home composer (and later the
 * navigation and "N new" counts). Never pending ones and never anyone else's
 * memberships. Bounded by the membership limit; ordered by id so the result
 * is deterministic (the client sorts names for its locale).
 */
export function listMemberCommunities(db: PrismaClient, token: unknown) {
  return authorized(db, token, async (tx, userId) => ({ items: await memberCommunityRows(tx, userId) }));
}

/** The query behind listMemberCommunities, for reads that add to it in the same transaction. */
export async function memberCommunityRows(tx: Transaction, userId: string) {
  const rows = await tx.communityMembership.findMany({ where: { userId, status: "MEMBER" },
    orderBy: { communityId: "asc" }, take: membershipLimit + 1,
    select: { community: { select: { id: true, name: true, visibility: true, ownerId: true } } } });
  if (rows.length > membershipLimit) throw new CommunityError(429);
  return rows.map(({ community: { ownerId, ...community } }) => ({ ...community, isOwner: ownerId === userId }));
}

/**
 * Discover's projection of one community: name, description, visibility and
 * the viewer's own role and membership; never posts, members or counts. Every
 * signed-in user may read it, exactly as Discover lists it. Shown under "no
 * access" on the community's own page (owner decision 2026-11-28). Null when
 * the community does not exist.
 */
export function readCommunitySummary(db: PrismaClient, token: unknown, value: unknown) {
  const id = communityId(value);
  return authorized(db, token, async (tx, userId): Promise<DiscoveryItem | null> => (await discoveryRows(tx, userId, { where: { id }, take: 1 }))[0] ?? null);
}

export function readCommunity(db: PrismaClient, token: unknown, value: unknown) {
  const id = communityId(value);
  return authorized(db, token, async (tx, userId) => {
    const community = await lockedCommunity(tx, id, false);
    const membership = await tx.communityMembership.findUnique({ where: { communityId_userId: { communityId: id, userId } }, select: { status: true } });
    const isOwner = community.ownerId === userId;
    if (community.visibility === "PRIVATE" && !isOwner && membership?.status !== "MEMBER") throw new CommunityError(404);
    return { id, name: community.name, description: community.description, visibility: community.visibility,
      isOwner, membership: membership?.status ?? null };
  });
}

/**
 * The owner's view of members and join requests. Only the community's owner
 * may read it (checked here, under the community lock); `status` narrows it to
 * pending requests or approved members (owner decision B2, 2026-11-28).
 */
export function listMemberships(db: PrismaClient, token: unknown, value: unknown, cursor?: unknown, status?: MembershipStatusFilter) {
  const id = communityId(value), after = cursor === undefined ? undefined : communityId(cursor);
  if (status !== undefined && status !== "PENDING" && status !== "MEMBER") throw new Error("Invalid membership status");
  return authorized(db, token, async (tx, userId) => {
    const community = await lockedCommunity(tx, id, false);
    if (community.ownerId !== userId) throw new CommunityError(403);
    const rows = await tx.communityMembership.findMany({ where: { communityId: id, ...(status ? { status } : {}), ...(after ? { userId: { gt: after } } : {}) },
      orderBy: { userId: "asc" }, take: communityPageSize + 1,
      select: { userId: true, status: true, user: { select: { profile: { select: { displayName: true } } } } } });
    const items = rows.slice(0, communityPageSize).map((row) => ({ userId: row.userId, status: row.status,
      displayName: row.user.profile?.displayName ?? null, isOwner: row.userId === userId }));
    return { items, next: rows.length > communityPageSize ? items.at(-1)!.userId : null };
  });
}

/**
 * Leaving, removal and rejection delete the membership row, and with it the
 * user's visit row for the community, in the same transaction (owner A1,
 * 2026-11-29): visit rows exist only for current members.
 */
async function endMembership(tx: Transaction, where: { communityId: string; userId: string }) {
  await tx.communityMembership.deleteMany({ where });
  await tx.communityVisit.deleteMany({ where });
}

export function changeMembership(db: PrismaClient, token: unknown, value: unknown, input: Record<string, unknown>) {
  const id = communityId(value), command = membershipInput(input);
  return mutating(db, token, async (tx, userId) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`community-budget:${userId}`}::text, 0))::text`;
    const community = await lockedCommunity(tx, id, true);
    if (command.action === "approve" || command.action === "remove") {
      if (community.ownerId !== userId) throw new CommunityError(403);
      if (command.userId === community.ownerId) throw new CommunityError(409);
      const where = { communityId: id, userId: command.userId! };
      if (command.action === "approve") {
        const current = await tx.communityMembership.findUnique({ where: { communityId_userId: where } });
        if (!current) throw new CommunityError(404); // Approval cannot invent a request.
        if (current.status === "PENDING") await tx.communityMembership.update({ where: { communityId_userId: where }, data: { status: "MEMBER" } });
      } else await endMembership(tx, where); // Removal, including rejecting a pending request.
      return;
    }
    if (community.ownerId === userId) {
      if (command.action === "leave") throw new CommunityError(409);
      return;
    }
    const where = { communityId: id, userId };
    if (command.action === "leave") { await endMembership(tx, where); return; }
    // Serialize all transitions per community. Repeated requests preserve MEMBER
    // status, and never downgrade an approved private member to PENDING.
    if (await tx.communityMembership.findUnique({ where: { communityId_userId: where } })) return;
    if (await tx.communityMembership.count({ where: { userId } }) >= membershipLimit) throw new CommunityError(429);
    // The join time bounds "N new" (posts before it are never new), so it uses
    // the same database clock as post times, under this exclusive lock (clock.ts).
    const createdAt = new Date(await listReadTime(tx));
    await tx.communityMembership.create({ data: { ...where, status: community.visibility === "PUBLIC" ? "MEMBER" : "PENDING", createdAt } });
  });
}

type PostCommunity = { id: string; ownerId: string; visibility: "PUBLIC" | "PRIVATE" };
// Who may open a community's posts: anyone in a public community; in a private
// one a current MEMBER, or its owner unless the caller requires membership.
// This is the post page's rule. Save and the Saved list use it as it is
// (through withCommunityPostAccess and readableCommunities), never a copy.
function canReadPosts(community: PostCommunity, userId: string, member: boolean, requirePrivateMembership: boolean) {
  return community.visibility === "PUBLIC" || member || (!requirePrivateMembership && community.ownerId === userId);
}

// Posts share the same session/clock and community-lock boundaries as membership
// changes. Reads hold a shared lock; posting and membership transitions serialize.
export function withCommunityPostAccess<T>(db: PrismaClient, token: unknown, value: unknown, write: boolean,
  run: (tx: Transaction, community: PostCommunity, userId: string, member: boolean) => Promise<T>, budget = "m3-post-write", requirePrivateMembership = false, requireProfile = true) {
  const id = communityId(value);
  const execute = async (tx: Transaction, userId: string) => {
    const community = await lockedCommunity(tx, id, write);
    const membership = await tx.communityMembership.findUnique({ where: { communityId_userId: { communityId: id, userId } }, select: { status: true } });
    const member = membership?.status === "MEMBER";
    if (!canReadPosts(community, userId, member, requirePrivateMembership)) throw new CommunityError(404);
    if (write && !member) throw new CommunityError(403);
    return run(tx, community, userId, member);
  };
  return write ? mutating(db, token, execute, requireProfile, budget) : authorized(db, token, execute);
}

/**
 * For a list that mixes communities (the Saved list): which of these
 * communities' posts the viewer may open right now, by the post page's own
 * rule (canReadPosts, as readPost calls it), and whether the viewer is a
 * member. Takes the same shared locks as the post page, sorted, in one round
 * trip, so a membership change cannot interleave before the transaction ends.
 * Call inside an authorized transaction with a bounded list of ids.
 */
export async function readableCommunities(tx: Transaction, ids: string[], userId: string) {
  const readable = new Map<string, { member: boolean }>();
  const sorted = [...new Set(ids)].sort();
  if (!sorted.length) return readable;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(id::text, 0))::text
    FROM (SELECT unnest(${sorted}::uuid[]) AS id ORDER BY id) communities`;
  const communities = await tx.community.findMany({ where: { id: { in: sorted } }, select: { id: true, ownerId: true, visibility: true } });
  const members = new Set((await tx.communityMembership.findMany({ where: { userId, status: "MEMBER", communityId: { in: sorted } },
    select: { communityId: true } })).map(row => row.communityId));
  for (const community of communities) {
    const member = members.has(community.id);
    if (canReadPosts(community, userId, member, false)) readable.set(community.id, { member });
  }
  return readable;
}
