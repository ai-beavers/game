// Tests for the list of people on the Organizers board. Run: bun test src/features/organizers
import { expect, test } from "bun:test";
import { LINK_CHARS, MOST, NAME_CHARS, ORGANIZERS } from "./list.ts";

test("it holds between one and eight entries", () => {
  // Empty means the people are not confirmed yet (list.ts): the board must not ship with nobody on it.
  expect(ORGANIZERS.length, "people confirmed by a maintainer").toBeGreaterThanOrEqual(1);
  expect(ORGANIZERS.length).toBeLessThanOrEqual(MOST);
});

test("every entry has a name and a link, each fitting on one line of the face", () => {
  for (const { name, link } of ORGANIZERS) {
    expect(name.trim(), "a name").not.toBe("");
    expect(link.trim(), `the link of ${name}`).not.toBe("");
    expect([...name].length, name).toBeLessThanOrEqual(NAME_CHARS);
    expect([...link].length, link).toBeLessThanOrEqual(LINK_CHARS);
    expect(/\n/.test(name + link), `${name}: one line each`).toBe(false);
  }
});

test("nobody is on it twice", () => {
  const names = ORGANIZERS.map((o) => o.name.toLowerCase());
  expect(new Set(names).size).toBe(names.length);
});
