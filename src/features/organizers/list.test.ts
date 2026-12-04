// Tests for the list of people on the Organizers board. Run: bun test src/features/organizers
import { expect, test } from "bun:test";
import { LINK_CHARS, LODGE_CHARS, NAME_CHARS, ORGANIZERS } from "./list.ts";

test("it is not empty", () => {
  expect(ORGANIZERS.length).toBeGreaterThan(0);
});

test("every lodge, name and link is written, each fitting on one line of its column", () => {
  for (const { lodge, name, link } of ORGANIZERS) {
    expect(lodge.trim(), `the lodge of ${name}`).not.toBe("");
    expect(name.trim(), `a name in ${lodge}`).not.toBe("");
    expect(link.trim(), `the link of ${name}`).not.toBe("");
    expect([...lodge].length, lodge).toBeLessThanOrEqual(LODGE_CHARS);
    expect([...name].length, name).toBeLessThanOrEqual(NAME_CHARS);
    expect([...link].length, link).toBeLessThanOrEqual(LINK_CHARS);
    expect(/[\r\n]/.test(lodge + name + link), `${name}: one line each`).toBe(false);
    expect(/^(https?:\/\/|www\.)/.test(link), `${link}: written without https:// and www.`).toBe(false);
  }
});

test("no link is on it twice", () => {
  const links = ORGANIZERS.map((o) => o.link.toLowerCase());
  expect(new Set(links).size).toBe(links.length);
});

test("the entries of a lodge stand together", () => {
  const seen = new Set<string>();
  ORGANIZERS.forEach((o, i) => {
    if (i > 0 && ORGANIZERS[i - 1]!.lodge === o.lodge) return;
    expect(seen.has(o.lodge), `${o.lodge} comes back at ${o.name}`).toBe(false);
    seen.add(o.lodge);
  });
});
