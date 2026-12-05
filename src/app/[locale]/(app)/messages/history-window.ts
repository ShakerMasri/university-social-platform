import type { Message } from "./data";

// A sliding window bounds DOM/text memory while still allowing arbitrarily old
// pages. Refresh returns to the latest batch after newer rows leave the window.
const historyWindowSize = 200;
export function prependOlderMessages(older: Message[], current: Message[]) {
  const seen = new Set<string>();
  const combined = [...older, ...current].filter(item => {
    if (seen.has(item.id)) return false;
    seen.add(item.id); return true;
  });
  return { items: combined.slice(0, historyWindowSize), omittedNewer: combined.length > historyWindowSize };
}

// After a send: the other person's newer messages and mine join the bottom,
// in (time, id) order: a retried send's reply can include messages written
// after the original send. The window keeps the newest rows; dropping the
// oldest leaves older paging available from the new first row.
const order = (a: Message, b: Message) => {
  const time = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  return time !== 0 ? time : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};
export function appendNewerMessages(current: Message[], newer: Message[]) {
  const seen = new Set(current.map(item => item.id));
  const added = newer.filter(item => {
    if (seen.has(item.id)) return false;
    seen.add(item.id); return true;
  }).sort(order);
  const combined = [...current, ...added];
  return { items: combined.slice(-historyWindowSize), droppedOlder: combined.length > historyWindowSize };
}
