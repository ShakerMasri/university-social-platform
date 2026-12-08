import "server-only";
import type { DirectConversation, Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { communityId } from "../communities/policy.ts";
import { authorized, reserveAttempt } from "../communities/service.ts";
import { sessionInTransaction } from "../identity/service.ts";
import { digest, tokenValid } from "../identity/policy.ts";
import { lockDirectoryProfile } from "../profiles/locking.ts";
import { canAppendMessage, conversationCursor, conversationCursorInput, decideMessageRequest, markReadInput, messageBlockInput, messageInput,
  messagePageSize, messagePair, pendingMessageLimit, sendCatchUpLimit, unreadConversationLimit } from "./policy.ts";

type Transaction = Prisma.TransactionClient;
type Target = { directoryId: string } | { conversationId: string };
export class MessagingError extends Error {
  readonly status: 401 | 403 | 404 | 409;
  constructor(status: 401 | 403 | 404 | 409) { super("Messaging unavailable"); this.status = status; }
}
const unavailable = () => new MessagingError(404);
const isParticipant = (row: DirectConversation, actorId: string) => row.firstId === actorId || row.secondId === actorId;
const isBlocked = (row: DirectConversation) => row.firstBlocked || row.secondBlocked;

async function clock(tx: Transaction) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return row.now;
}
async function sessionCandidate(tx: Transaction, token: unknown) {
  if (typeof token !== "string" || !tokenValid(token)) throw new MessagingError(401);
  const candidate = await tx.session.findUnique({ where: { tokenDigest: digest(token) }, select: { userId: true } });
  if (!candidate) throw new MessagingError(401);
  return candidate.userId;
}
async function liveActor(tx: Transaction, token: unknown) {
  const access = await sessionInTransaction(tx, token);
  if (!access) throw new MessagingError(401);
  if (!access.session.user.profile) throw new MessagingError(403);
  return access.session.userId;
}
async function lockAccount(tx: Transaction, id: string) {
  // SHARE also blocks verification-changing non-key UPDATE. Acquire accounts
  // before the session, matching sign-in's account -> session order.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id}::uuid FOR SHARE`;
}
async function pairLock(tx: Transaction, firstId: string, secondId: string) {
  // Prisma 7 has no advisory-lock API. Values are bound; hash collisions merely
  // serialize unrelated pairs. Every pair read/mutation uses this same lock.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`direct-pair:${firstId}:${secondId}`}::text, 0))::text`;
}
// The one unread rule (plan C6), used by the badge count and the inbox rows,
// over exactly the inbox's rows (every conversation I take part in, including
// those whose peer is unavailable). Unread: the newest message is later than my
// read marker, both database-clock times; append() moves the sender's marker
// with each send, so my own messages never count. Rejected conversations and a
// block by either person never count, for both people.
function unreadWhere(tx: Transaction, actorId: string): Prisma.DirectConversationWhereInput {
  const fields = tx.directConversation.fields;
  return { state: { not: "REJECTED" }, firstBlocked: false, secondBlocked: false, OR: [
    { firstId: actorId, OR: [{ firstReadAt: null }, { lastMessageAt: { gt: fields.firstReadAt } }] },
    { secondId: actorId, OR: [{ secondReadAt: null }, { lastMessageAt: { gt: fields.secondReadAt } }] },
  ] };
}
const participantWhere = (actorId: string): Prisma.DirectConversationWhereInput => ({ OR: [{ firstId: actorId }, { secondId: actorId }] });
// Also used inside the header's one read (countUnreadConversationsIn).
export function countUnread(tx: Transaction, actorId: string) {
  return tx.directConversation.count({ where: { AND: [participantWhere(actorId), unreadWhere(tx, actorId)] }, take: unreadConversationLimit });
}
// The caller's own marker only, never moved backwards (GREATEST). Callers hold
// the pair lock and pass the row they read under it.
async function moveReadMarker(tx: Transaction, row: DirectConversation, actorId: string, time: Date) {
  const first = row.firstId === actorId, current = first ? row.firstReadAt : row.secondReadAt;
  if (current && current >= time) return;
  await tx.directConversation.update({ where: { id: row.id }, data: first ? { firstReadAt: time } : { secondReadAt: time } });
}

async function verifiedProfiles(tx: Transaction, firstId: string, secondId: string) {
  for (const id of [firstId, secondId]) await lockDirectoryProfile(tx, id);
  const accounts = await tx.user.findMany({ where: { id: { in: [firstId, secondId] }, emailVerifiedAt: { not: null }, profile: { isNot: null } }, select: { id: true } });
  if (accounts.length !== 2) throw unavailable();
}

// Callers cannot supply
// actor IDs, original recipient, request state, counts or block ownership.
async function withPair<T>(db: PrismaClient, token: unknown, target: Target,
  run: (tx: Transaction, actorId: string, pair: { firstId: string; secondId: string }, row: DirectConversation | null) => Promise<T>) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '4000', true)`;
    const actorId = await sessionCandidate(tx, token);
    let otherId: string;
    if ("directoryId" in target) {
      const profile = await tx.profile.findUnique({ where: { directoryId: target.directoryId }, select: { userId: true } });
      if (!profile || profile.userId === actorId) throw unavailable();
      otherId = profile.userId;
    } else {
      const row = await tx.directConversation.findUnique({ where: { id: target.conversationId } });
      if (!row || !isParticipant(row, actorId)) throw unavailable();
      otherId = row.firstId === actorId ? row.secondId : row.firstId;
    }
    const pair = messagePair(actorId, otherId);
    for (const id of [pair.firstId, pair.secondId]) await lockAccount(tx, id);
    await liveActor(tx, token);
    await pairLock(tx, pair.firstId, pair.secondId);
    const row = await tx.directConversation.findUnique({ where: { firstId_secondId: pair } });
    if ("conversationId" in target && row?.id !== target.conversationId) throw unavailable();
    const result = await run(tx, actorId, pair, row);
    // Throw after lock waits/writes so expiry rolls back the complete mutation.
    await liveActor(tx, token);
    return result;
  });
}
type Anchor = { id: string; createdAt: Date };
// The other person's messages after the newest one the sender's thread shows,
// oldest first, under the same pair lock and participant check as the send.
async function newerFromOther(tx: Transaction, conversationId: string, actorId: string, anchor: Anchor | null) {
  if (!anchor) return { newer: [], more: false };
  const rows = await tx.directMessage.findMany({ where: { conversationId, senderId: { not: actorId }, OR: [
    { createdAt: { gt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { gt: anchor.id } }] },
  orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: sendCatchUpLimit + 1, select: { id: true, body: true, createdAt: true } });
  return { newer: rows.slice(0, sendCatchUpLimit).map(message => ({ ...message, mine: false })), more: rows.length > sendCatchUpLimit };
}
// Every send goes through here (a later push signal hooks in here too). The
// reply also carries the other person's messages newer than `input.after`, so
// a message that arrived while the sender typed is shown, not silently read,
// and the sender's new unread count (sending marks the conversation read).
async function append(tx: Transaction, actorId: string, pair: { firstId: string; secondId: string },
  row: DirectConversation | null, input: ReturnType<typeof messageInput>) {
  await verifiedProfiles(tx, pair.firstId, pair.secondId);
  if (row && (isBlocked(row) || row.state === "REJECTED" || (row.state === "PENDING" && row.initiatorId !== actorId))) throw new MessagingError(403);
  // The shown message must belong to this conversation (else the same 404),
  // checked before anything is written.
  const anchor = input.after ? row && await tx.directMessage.findFirst({ where: { id: input.after, conversationId: row.id }, select: { id: true, createdAt: true } }) : null;
  if (input.after && !anchor) throw unavailable();
  // One database-clock reading for the message and the conversation's
  // lastMessageAt, written in this transaction (the one-clock rule).
  const now = await clock(tx);
  // Sending also marks the conversation read for the sender, at the same time.
  const conversation = row ?? await tx.directConversation.create({ data: { ...pair, initiatorId: actorId, pendingMessages: 1, lastMessageAt: now,
    ...(pair.firstId === actorId ? { firstReadAt: now } : { secondReadAt: now }) } });
  const submissionKey = digest(`m4-message:${conversation.id}:${actorId}:${input.requestId}`);
  // Live account/session/block/request authorization precedes retry lookup;
  // the pending cap applies only to new writes, including concurrent fifths.
  const existing = await tx.directMessage.findUnique({ where: { submissionKey } });
  if (existing) {
    if (existing.body !== input.body) throw new MessagingError(409);
    return { conversationId: conversation.id, messageId: existing.id, createdAt: existing.createdAt,
      ...await newerFromOther(tx, conversation.id, actorId, anchor), unread: await countUnread(tx, actorId) };
  }
  if (row && !canAppendMessage(row, actorId, false)) throw new MessagingError(403);
  const message = await tx.directMessage.create({ data: { conversationId: conversation.id, senderId: actorId,
    submissionKey, body: input.body, createdAt: now }, select: { id: true, createdAt: true } });
  if (row) {
    // GREATEST for both: a clock step backwards never moves the inbox order
    // or a read marker back. The sender's read time is at least the new
    // lastMessageAt, so after a step back their own send cannot leave the
    // conversation unread for them (lastMessageAt > readAt).
    const lastMessageAt = now > row.lastMessageAt ? now : row.lastMessageAt;
    const marker = row.firstId === actorId ? row.firstReadAt : row.secondReadAt;
    const readAt = marker && marker > lastMessageAt ? marker : lastMessageAt;
    await tx.directConversation.update({ where: { id: row.id }, data: {
      lastMessageAt,
      ...(row.firstId === actorId ? { firstReadAt: readAt } : { secondReadAt: readAt }),
      ...(row.state === "PENDING" ? { pendingMessages: { increment: 1 } } : {}) } });
  }
  return { conversationId: conversation.id, messageId: message.id, createdAt: message.createdAt,
    ...await newerFromOther(tx, conversation.id, actorId, anchor), unread: await countUnread(tx, actorId) };
}

export async function contactPerson(db: PrismaClient, token: unknown, directoryValue: unknown, value: Record<string, unknown>) {
  const directoryId = communityId(directoryValue), input = messageInput(value);
  await reserveAttempt(db, token, "m4-message-contact", true);
  await reserveAttempt(db, token, "m4-message-send", true);
  return withPair(db, token, { directoryId }, (tx, actor, pair, row) => append(tx, actor, pair, row, input));
}
export async function sendMessage(db: PrismaClient, token: unknown, conversationValue: unknown, value: Record<string, unknown>) {
  const conversationId = communityId(conversationValue), input = messageInput(value);
  await reserveAttempt(db, token, "m4-message-send", true);
  return withPair(db, token, { conversationId }, (tx, actor, pair, row) => append(tx, actor, pair, row, input));
}
export async function decideConversation(db: PrismaClient, token: unknown, conversationValue: unknown, decision: unknown) {
  const conversationId = communityId(conversationValue);
  if (decision !== "accept" && decision !== "reject") throw new Error("Invalid message decision");
  await reserveAttempt(db, token, "m4-message-decision", true);
  return withPair(db, token, { conversationId }, async (tx, actor, pair, row) => {
    if (!row) throw unavailable();
    if (decision === "accept") await verifiedProfiles(tx, pair.firstId, pair.secondId);
    let state: DirectConversation["state"];
    try { state = decideMessageRequest(row, actor, decision, isBlocked(row)); }
    catch { throw new MessagingError(403); }
    await tx.directConversation.update({ where: { id: row.id }, data: { state } });
    return { id: row.id, state };
  });
}
export async function blockConversation(db: PrismaClient, token: unknown, conversationValue: unknown, value: Record<string, unknown>) {
  const conversationId = communityId(conversationValue), { blocked } = messageBlockInput(value);
  await reserveAttempt(db, token, "m4-message-block", true);
  return withPair(db, token, { conversationId }, async (tx, actor, _pair, row) => {
    if (!row) throw unavailable();
    await tx.directConversation.update({ where: { id: row.id }, data: row.firstId === actor ? { firstBlocked: blocked } : { secondBlocked: blocked } });
    return { blockedByMe: blocked };
  });
}

// Every read mark from a reader goes through here (a later push signal hooks
// in here and in append()). Moves the caller's own read time up to one message
// of this conversation, for any current participant with a live verified
// session and profile, including blocked and rejected conversations whose
// history stays readable. Never changes request state, blocks or delivery.
// Returns the caller's new unread count.
export async function markConversationRead(db: PrismaClient, token: unknown, conversationValue: unknown, value: Record<string, unknown>) {
  const conversationId = communityId(conversationValue), { upTo } = markReadInput(value);
  await reserveAttempt(db, token, "m4-message-mark-read", true);
  return withPair(db, token, { conversationId }, async (tx, actor, _pair, row) => {
    if (!row) throw unavailable();
    const message = await tx.directMessage.findFirst({ where: { id: upTo, conversationId }, select: { createdAt: true } });
    if (!message) throw unavailable();
    await moveReadMarker(tx, row, actor, message.createdAt);
    return { unread: await countUnread(tx, actor) };
  });
}
// For the header badge: no budget, like the notification count. Same 4-second
// statement limit as the other messaging transactions.
export function countUnreadConversations(db: PrismaClient, token: unknown) {
  return authorized(db, token, async (tx, actorId) => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '4000', true)`;
    return countUnread(tx, actorId);
  }, true);
}

const peerSelect = { emailVerifiedAt: true, profile: { select: { displayName: true, directoryId: true } } } satisfies Prisma.UserSelect;
type Peer = { emailVerifiedAt: Date | null; profile: { displayName: string; directoryId: string } | null };
function conversationProjection(row: DirectConversation, actor: string, peer: Peer) {
  const available = Boolean(peer.emailVerifiedAt && peer.profile);
  const blocked = isBlocked(row), initiatedByMe = row.initiatorId === actor;
  return { id: row.id, state: row.state, initiatedByMe,
    peer: available ? peer.profile : null,
    blockedByMe: row.firstId === actor ? row.firstBlocked : row.secondBlocked,
    contactBlocked: blocked, pendingRemaining: row.state === "PENDING" && initiatedByMe ? pendingMessageLimit - row.pendingMessages : 0,
    canSend: available && canAppendMessage(row, actor, blocked),
    canAccept: available && !initiatedByMe && !blocked && row.state !== "ACCEPTED",
    canReject: !initiatedByMe && row.state === "PENDING" };
}

export async function readMessages(db: PrismaClient, token: unknown, conversationValue: unknown, cursor?: unknown) {
  const conversationId = communityId(conversationValue), before = cursor === undefined ? undefined : communityId(cursor);
  await reserveAttempt(db, token, "m4-message-read", true);
  return withPair(db, token, { conversationId }, async (tx, actor, _pair, row) => {
    if (!row) throw unavailable();
    for (const account of [row.firstId, row.secondId]) await lockDirectoryProfile(tx, account);
    // History stays readable after rejection/block or loss of peer verification.
    const anchor = before ? await tx.directMessage.findFirst({ where: { id: before, conversationId }, select: { createdAt: true, id: true } }) : null;
    if (before && !anchor) throw unavailable();
    const rows = await tx.directMessage.findMany({ where: { conversationId, ...(anchor ? { OR: [
      { createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } },
    ] } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: messagePageSize + 1,
    select: { id: true, body: true, senderId: true, createdAt: true } });
    // Read the newest bounded batch, then display that batch chronologically.
    const items = rows.slice(0, messagePageSize).reverse().map(({ senderId, ...message }) => ({ ...message, mine: senderId === actor }));
    const peer = await tx.user.findUniqueOrThrow({ where: { id: row.firstId === actor ? row.secondId : row.firstId }, select: peerSelect });
    const profile = await tx.profile.findUniqueOrThrow({ where: { userId: actor }, select: { directoryId: true } });
    return { items, next: rows.length > messagePageSize ? items[0].id : null,
      ...conversationProjection(row, actor, peer), scope: profile.directoryId };
  });
}
export async function listConversations(db: PrismaClient, token: unknown, cursor?: unknown) {
  const after = cursor === undefined ? undefined : conversationCursorInput(cursor);
  await reserveAttempt(db, token, "m4-message-read", true);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '4000', true)`;
    const actor = await sessionCandidate(tx, token);
    const participant = participantWhere(actor);
    // Newest activity first. The cursor keeps the values that ended the last
    // page, so later activity never repeats a row on the next page.
    const order: Prisma.DirectConversationOrderByWithRelationInput[] = [{ lastMessageAt: "desc" }, { id: "desc" }];
    const keyset: Prisma.DirectConversationWhereInput = after ? { OR: [{ lastMessageAt: { lt: after.lastMessageAt } },
      { lastMessageAt: after.lastMessageAt, id: { lt: after.id } }] } : {};
    // Lock the bounded candidate accounts in the same global order as pair
    // operations, before the session. Labels must not outlive a peer's verified
    // profile while this response is being constructed.
    const candidates = await tx.directConversation.findMany({ where: { AND: [participant, keyset] },
      orderBy: order, take: messagePageSize + 1, select: { id: true, firstId: true, secondId: true, lastMessageAt: true } });
    const accounts = [...new Set([actor, ...candidates.flatMap(row => [row.firstId, row.secondId])])].sort();
    for (const id of accounts) await lockAccount(tx, id);
    await liveActor(tx, token);
    for (const id of accounts) await lockDirectoryProfile(tx, id);
    if (after && !await tx.directConversation.findFirst({ where: { AND: [{ id: after.id }, participant] }, select: { id: true } })) throw unavailable();
    // No message previews, private email, internal account IDs or unbounded counts.
    const pageIds = candidates.slice(0, messagePageSize).map(row => row.id);
    const rows = await tx.directConversation.findMany({ where: { AND: [participant, { id: { in: pageIds } }] },
      orderBy: order, include: { first: { select: peerSelect }, second: { select: peerSelect } } });
    // Row dots and the count use the same rule (unreadWhere) over the same rows.
    const unreadIds = new Set((await tx.directConversation.findMany({ where: { AND: [participant, unreadWhere(tx, actor), { id: { in: pageIds } }] },
      select: { id: true } })).map(row => row.id));
    // activeAt is the newest message's time, the same for both people (not read state).
    const items = rows.map(row => ({ ...conversationProjection(row, actor, row.firstId === actor ? row.second : row.first),
      unread: unreadIds.has(row.id), activeAt: row.lastMessageAt }));
    const unread = await countUnread(tx, actor);
    const profile = await tx.profile.findUniqueOrThrow({ where: { userId: actor }, select: { directoryId: true } });
    await liveActor(tx, token);
    // The cursor comes from the candidate read that defined this page.
    const last = candidates[messagePageSize - 1];
    return { items, unread, next: candidates.length > messagePageSize ? conversationCursor(last.id, last.lastMessageAt) : null, scope: profile.directoryId };
  });
}
