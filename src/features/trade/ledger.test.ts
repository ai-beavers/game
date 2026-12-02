// Tests for the trade feature's ledger: paying fills a pile, the price empties it and adds one good, and the counts
// survive a save and a load. Run: bun test src/features/trade
import { describe, expect, test } from "bun:test";
import { buy, buyText, craft, craftText, salePrice, sell, sellText, GOODS, goodOf, label, load, missing, newLedger, offerText, pay, POST_GOODS, type Ledger } from "./ledger.ts";
import { shelf } from "./hold.ts";

describe("the ledger", () => {
  test("the goods, in order, with their prices in sticks", () => {
    expect(GOODS.filter((g) => g.at !== "workbench").map((g) => [g.id, g.price])).toEqual([["pinecone", 1], ["feather", 2], ["shell", 3], ["loaf", 3]]);
    expect(goodOf("shell")?.name).toBe("shell");
    expect(goodOf("hat")).toBeUndefined();
  });
  test("paying fills a pile; the price empties it and adds one good, again and again", () => {
    const l = newLedger();
    expect(offerText(l, "feather")).toBe("Trade for feather, 0/2");
    expect(pay(l, "feather")).toEqual({ good: "feather", paid: 1, bought: false, count: 0 });
    expect(offerText(l, "feather")).toBe("Trade for feather, 1/2");
    expect(pay(l, "feather")).toEqual({ good: "feather", paid: 0, bought: true, count: 1 });
    expect(pay(l, "pinecone")).toEqual({ good: "pinecone", paid: 0, bought: true, count: 1 });
    expect(pay(l, "pinecone")).toMatchObject({ bought: true, count: 2 });
    expect(pay(l, "hat")).toBeUndefined();
    expect(l.owned).toEqual({ pinecone: 2, feather: 1 });
  });
  test("counts survive a save and a load; anything broken loads as a fresh ledger", () => {
    const l = newLedger();
    pay(l, "shell"); pay(l, "pinecone");
    expect(load(JSON.stringify(l))).toEqual(l);
    for (const bad of [null, "", "{", "[]", '{"version":2}', '{"version":1,"paid":3,"owned":{}}']) expect(load(bad)).toEqual(newLedger());
    expect(load('{"version":1,"paid":{"shell":-4,"hat":2},"owned":{"feather":1.5,"pinecone":3}}')).toEqual({ ...newLedger(), owned: { pinecone: 3 } });
  });
});

describe("the loaf, baked at the bakery from the same ledger", () => {
  test("three sticks bake one loaf and clear its paid count; the prompt counts n/3", () => {
    const l = newLedger();
    expect(offerText(l, "loaf")).toBe("Bake a loaf, 0/3");
    expect(pay(l, "loaf")).toEqual({ good: "loaf", paid: 1, bought: false, count: 0 });
    expect(offerText(l, "loaf")).toBe("Bake a loaf, 1/3");
    pay(l, "loaf");
    expect(offerText(l, "loaf")).toBe("Bake a loaf, 2/3");
    expect(pay(l, "loaf")).toEqual({ good: "loaf", paid: 0, bought: true, count: 1 });
    expect(l.paid.loaf).toBeUndefined();
    expect(offerText(l, "loaf")).toBe("Bake a loaf, 0/3");
  });
  test("the trading post lays out its own goods, never the loaf", () => {
    expect(POST_GOODS.map((g) => g.id)).toEqual(["pinecone", "feather", "shell"]);
    expect(goodOf("loaf")?.at).toBe("bakery");
  });
  test("the backpack row lists Loaf ×n next to the post's goods", () => {
    const l = newLedger();
    pay(l, "pinecone"); pay(l, "pinecone");
    for (let k = 0; k < 6; k++) pay(l, "loaf");
    expect(shelf(l).map((id) => label(id, l.owned[id]!))).toEqual(["Pinecone ×2", "Loaf ×2"]);
  });
  test("an old ledger without loaves loads; a broken loaf count is dropped", () => {
    expect(load('{"version":1,"paid":{"feather":1},"owned":{"shell":2}}')).toEqual({ version: 1, paid: { feather: 1 }, owned: { shell: 2 } });
    expect(load('{"version":1,"paid":{"loaf":7},"owned":{"loaf":"many","pinecone":1}}')).toEqual({ version: 1, paid: { loaf: 2 }, owned: { pinecone: 1 } });
    expect(load('{"version":1,"paid":{"loaf":-1},"owned":{"loaf":2.5}}')).toEqual(newLedger());
  });
});

const owning = (owned: Record<string, number>): Ledger => ({ ...newLedger(), owned });

describe("the charm, made at the workbench from a feather and a shell", () => {
  test("the charm is a good of the workbench, after the loaf, with its recipe", () => {
    expect(GOODS.map((g) => g.id)).toEqual(["pinecone", "feather", "shell", "loaf", "charm"]);
    expect(goodOf("charm")).toMatchObject({ at: "workbench", recipe: ["feather", "shell"] });
    expect(POST_GOODS.map((g) => g.id)).not.toContain("charm");
  });
  test("with both goods it can be made; the bench says so", () => {
    const l = owning({ feather: 1, shell: 2 });
    expect(missing(l, "charm")).toEqual([]);
    expect(craftText(l, "charm")).toBe("Make a charm (feather + shell)");
  });
  test("a good missing: the bench names only what is missing", () => {
    expect(missing(newLedger(), "charm")).toEqual(["feather", "shell"]);
    expect(craftText(newLedger(), "charm")).toBe("Needs a feather and a shell");
    expect(craftText(owning({ feather: 3 }), "charm")).toBe("Needs a shell");
    expect(craftText(owning({ shell: 1 }), "charm")).toBe("Needs a feather");
  });
  test("making uses up one feather and one shell and adds one charm, as long as there are pairs", () => {
    const l = owning({ feather: 2, shell: 1, pinecone: 1 });
    expect(craft(l, "charm")).toEqual({ good: "charm", count: 1 });
    expect(l.owned).toEqual({ feather: 1, pinecone: 1, charm: 1 });
    expect(craft(l, "charm")).toBeUndefined(); // no shell left
    expect(l.owned).toEqual({ feather: 1, pinecone: 1, charm: 1 });
    l.owned.shell = 1;
    expect(craft(l, "charm")).toEqual({ good: "charm", count: 2 });
    expect(l.owned).toEqual({ pinecone: 1, charm: 2 });
  });
  test("a refused make changes nothing; only a good with a recipe is made", () => {
    const l = owning({ shell: 1 });
    expect(craft(l, "charm")).toBeUndefined();
    expect(l.owned).toEqual({ shell: 1 });
    expect(craft(owning({ shell: 1 }), "shell")).toBeUndefined();
    expect(craft(l, "hat")).toBeUndefined();
  });
  test("charms survive a save and a load; an old save simply has none", () => {
    const l = owning({ charm: 3, feather: 1 });
    expect(load(JSON.stringify(l))).toEqual(l);
    expect(load('{"version":1,"paid":{"charm":2},"owned":{"charm":-1,"shell":1}}')).toEqual({ version: 1, paid: {}, owned: { shell: 1 } });
  });
  test("the hotbar lists the charm after the loaf", () => {
    const l = owning({ charm: 1, loaf: 1, pinecone: 2, feather: 1, shell: 1 });
    expect(shelf(l).map((id) => label(id, l.owned[id]!))).toEqual(["Pinecone ×2", "Feather ×1", "Shell ×1", "Loaf ×1", "Charm ×1"]);
  });
});

describe("coins: selling goods to the trading post and buying with them", () => {
  test("a good sells for what it cost in sticks; a charm for its feather and its shell", () => {
    expect(GOODS.map((g) => [g.id, salePrice(g.id)])).toEqual([["pinecone", 1], ["feather", 2], ["shell", 3], ["loaf", 3], ["charm", 5]]);
  });
  test("selling takes one good out of the backpack and pays its price in coins; the last one empties its count", () => {
    const l = owning({ loaf: 2, charm: 1 });
    expect(sell(l, "loaf")).toEqual({ good: "loaf", count: 1, coins: 3 });
    expect(sell(l, "charm")).toEqual({ good: "charm", count: 0, coins: 8 });
    expect(sell(l, "loaf")).toEqual({ good: "loaf", count: 0, coins: 11 });
    expect(l.owned).toEqual({});
    expect(l.coins).toBe(11);
  });
  test("selling a good not owned changes nothing", () => {
    const l = owning({ shell: 1 });
    expect(sell(l, "feather")).toBeUndefined();
    expect(sell(l, "hat")).toBeUndefined();
    expect(l).toEqual(owning({ shell: 1 }));
  });
  test("buying takes the good's whole price in coins at once; its stick pile stays as it was", () => {
    const l: Ledger = { version: 1, paid: { feather: 1 }, owned: { feather: 1 }, coins: 3 };
    expect(buy(l, "feather")).toEqual({ good: "feather", count: 2, coins: 1 });
    expect(buy(l, "pinecone")).toEqual({ good: "pinecone", count: 1, coins: 0 });
    expect(l).toEqual({ version: 1, paid: { feather: 1 }, owned: { feather: 2, pinecone: 1 }, coins: 0 });
  });
  test("too few coins, or a good that is not on the post: nothing is bought", () => {
    const l: Ledger = { ...newLedger(), coins: 2 };
    for (const id of ["shell", "loaf", "charm", "hat"]) expect(buy(l, id)).toBeUndefined();
    expect(buy(newLedger(), "pinecone")).toBeUndefined();
    expect(l).toEqual({ ...newLedger(), coins: 2 });
  });
  test("what E says: the sale, the purchase, or the coins it needs, one coin in the singular", () => {
    expect(sellText("loaf")).toBe("Sell loaf for 3 coins");
    expect(sellText("pinecone")).toBe("Sell pinecone for 1 coin");
    const l: Ledger = { ...newLedger(), coins: 2 };
    expect(buyText(l, "feather")).toBe("Buy feather for 2 coins");
    expect(buyText(l, "pinecone")).toBe("Buy pinecone for 1 coin");
    expect(buyText(l, "shell")).toBe("Needs 3 coins");
    expect(buyText(newLedger(), "feather")).toBe("Needs 2 coins");
    expect(buyText(newLedger(), "pinecone")).toBe("Needs 1 coin");
  });
  test("coins survive a save and a load; an old ledger has none; a broken count is dropped", () => {
    const l = owning({ loaf: 1 });
    sell(l, "loaf");
    expect(load(JSON.stringify(l))).toEqual({ ...newLedger(), coins: 3 });
    expect(load(JSON.stringify({ ...newLedger(), coins: 0 }))).toEqual({ ...newLedger(), coins: 0 });
    expect(load('{"version":1,"paid":{},"owned":{"shell":1}}')).toEqual(owning({ shell: 1 }));
    for (const bad of ['-2', '1.5', '"7"', 'null', '[3]']) expect(load(`{"version":1,"paid":{},"owned":{},"coins":${bad}}`).coins ?? 0).toBe(0);
  });
});
