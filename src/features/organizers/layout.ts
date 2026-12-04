// How the Organizers board puts its entries in columns: grouped by lodge in the list's order, the lodge as a heading
// over its people, each lodge whole in one column, the columns filled in order so that the tallest is as short as it
// can be (board.ts draws them).
//
//   columns(entries, 4)    → 4 columns, each a run of lodges: [{ lodge, people }, …]
//   lines(column)          → how many lines it takes: a heading per lodge and one per person
import type { Organizer } from "./list.ts";

export interface Lodge { lodge: string; people: Organizer[] }

export const lines = (column: readonly Lodge[]) => column.reduce((n, g) => n + 1 + g.people.length, 0);

/** The entries in `count` columns, a lodge never split over two. */
export function columns(entries: readonly Organizer[], count: number): Lodge[][] {
  const lodges: Lodge[] = [];
  for (const e of entries) {
    const last = lodges.at(-1);
    if (last?.lodge === e.lodge) last.people.push(e);
    else lodges.push({ lodge: e.lodge, people: [e] });
  }
  // best[k][i]: the tallest column when the first i lodges fill k columns, and where the last of them starts (on a
  // tie the later start, so the first columns are the fuller and any empty ones come last).
  const n = lodges.length, size = lodges.map((g) => 1 + g.people.length);
  const upto = [0]; for (const s of size) upto.push(upto.at(-1)! + s);
  const best = Array.from({ length: count + 1 }, () => Array.from({ length: n + 1 }, () => ({ tall: Infinity, from: 0 })));
  best[0]![0] = { tall: 0, from: 0 };
  for (let k = 1; k <= count; k++) for (let i = 0; i <= n; i++) for (let j = 0; j <= i; j++) {
    const tall = Math.max(best[k - 1]![j]!.tall, upto[i]! - upto[j]!);
    if (tall <= best[k]![i]!.tall) best[k]![i] = { tall, from: j };
  }
  const out: Lodge[][] = [];
  for (let k = count, i = n; k > 0; k--) { const j = best[k]![i]!.from; out.unshift(lodges.slice(j, i)); i = j; }
  return out;
}
