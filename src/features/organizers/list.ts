// The people on the Organizers board: the people who run AI Beavers who agreed to be shown, each named as they asked,
// with the website they chose written under the name (text only, never a click). Changing who is on the board is a
// change to this list alone; the drawing reads it (board.ts).
//
// Only a maintainer adds, changes or removes an entry, and only with the person's agreement. Never make up, guess or
// complete a name or a link. Until the people are confirmed the list stays empty and the board shows only its title.

export interface Organizer {
  /** As the person wants it written. */
  name: string;
  /** Their website as text, e.g. a bare domain. */
  link: string;
}

/** At most this many entries: the board's face has room for eight rows. */
export const MOST = 8;
/** Characters a name or a link may have and still be written at full size on one line of the face (board.ts shrinks
 *  a longer line to fit, which would make it hard to read from the path). */
export const NAME_CHARS = 24, LINK_CHARS = 34;

export const ORGANIZERS: readonly Organizer[] = [];
