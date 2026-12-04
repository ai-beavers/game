// How the Organizers board puts its entries in columns: grouped by lodge in the list's order, the lodge as a heading
// over its people, each lodge whole in one column, the columns filled in order so that the tallest is as short as it
// can be. The names of a lodge stand side by side in rows under its heading, as many as fit the column's width, and
// they are written as large as the face allows (board.ts draws them).
//
//   columns(entries, 4)                    → 4 columns, each a run of lodges: [{ lodge, people }, …]
//   lines(column)                          → how many lines it takes: a heading per lodge and one per person
//   fit(entries, { columns, width, height }, measure)
//                                          → the largest name size that fits, and every lodge's names in rows
import type { Organizer } from "./list.ts";

export interface Lodge { lodge: string; people: Organizer[] }

export const lines = (column: readonly Lodge[]) => column.reduce((n, g) => n + 1 + g.people.length, 0);

/** The entries in `count` columns, a lodge never split over two; `tall` says how tall a lodge is (default: a line
 *  for its heading and one per person). */
export function columns(entries: readonly Organizer[], count: number, tall = (g: Lodge) => 1 + g.people.length): Lodge[][] {
  const lodges: Lodge[] = [];
  for (const e of entries) {
    const last = lodges.at(-1);
    if (last?.lodge === e.lodge) last.people.push(e);
    else lodges.push({ lodge: e.lodge, people: [e] });
  }
  // best[k][i]: the tallest column when the first i lodges fill k columns, and where the last of them starts (on a
  // tie the later start, so the first columns are the fuller and any empty ones come last).
  const n = lodges.length, size = lodges.map(tall);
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

/** Of the name's size: a row's height, the gap between two names in a row, the heading's size and its line's height. */
const ROW = 1.3, GAP = 0.9, HEADING = 0.8, HEADING_LINE = 0.85 * ROW;

export interface Laid {
  /** The names' size, px; a row's height, the gap between two names side by side. */
  size: number; row: number; gap: number;
  heading: { size: number; line: number };
  columns: { lodge: string; rows: Organizer[][] }[][];
}

/** The names in rows of at most `room` wide, in order, a new row where the next would not fit. */
function flow(people: readonly Organizer[], room: number, gap: number, width: (name: string) => number) {
  const rows: Organizer[][] = [];
  let x = 0;
  for (const p of people) {
    const w = width(p.name), row = rows.at(-1);
    if (row && x + gap + w <= room) { row.push(p); x += gap + w; } else { rows.push([p]); x = w; }
  }
  return rows;
}

/** The entries on a face of `width` by `height` in `count` columns, the names as large as fits (whole px, at least
 *  8): no name or heading wider than its column, no column taller than the face. `measure(text, px)` is the width
 *  of a name written `px` high. */
export function fit(entries: readonly Organizer[], face: { columns: number; width: number; height: number },
  measure: (text: string, px: number) => number, headingWidth = measure): Laid {
  const room = face.width / face.columns;
  const lay = (size: number) => {
    const row = size * ROW, gap = size * GAP, heading = { size: Math.round(size * HEADING), line: size * HEADING_LINE };
    const rowsOf = new Map<Lodge, Organizer[][]>();
    const cols = columns(entries, face.columns, (g) => {
      const rows = flow(g.people, room, gap, (name) => measure(name, size));
      rowsOf.set(g, rows);
      return heading.line + rows.length * row;
    });
    const fits = cols.every((col) => col.reduce((h, g) => h + heading.line + rowsOf.get(g)!.length * row, 0) <= face.height)
      && entries.every((e) => measure(e.name, size) <= room && headingWidth(e.lodge, heading.size) <= room);
    return { fits, laid: { size, row, gap, heading, columns: cols.map((col) => col.map((g) => ({ lodge: g.lodge, rows: rowsOf.get(g)! }))) } };
  };
  let size = Math.max(8, Math.floor(face.height / ROW));
  for (; size > 8; size--) if (lay(size).fits) break;
  return lay(size).laid;
}
