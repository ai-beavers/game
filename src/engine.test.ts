import { afterEach, expect, spyOn, test } from "bun:test";
import { run, STEP, type Stage } from "./engine.ts";

const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
afterEach(() => {
  for (const [name, descriptor] of [["location", originalLocation], ["document", originalDocument]] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

for (const capped of [false, true]) test(`drawing ${capped ? "at 24 FPS" : "without a cap"} preserves input updates and fixed physics steps`, () => {
  Object.defineProperty(globalThis, "location", { configurable: true, value: { search: capped ? "?fps=24" : "" } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { title: "starting" } });
  let now = 0, tick = () => {}, draws = 0, updates = 0, inputs = 0;
  const steps: number[] = [];
  const clock = spyOn(performance, "now").mockImplementation(() => now);
  try {
    const stage = {
      engine: { runRenderLoop: (callback: () => void) => { tick = callback; } },
      physics: { step: (dt: number) => steps.push(dt) },
      draw: () => { draws++; }, paused: false, timeScale: 1,
    } as unknown as Stage;
    run(stage, () => { inputs++; }, () => { updates++; });
    // One second of display callbacks: skipping pictures must not skip input/physics updates.
    for (let frame = 1; frame <= 60; frame++) { now = frame * 1000 / 60; tick(); }
    expect(updates).toBe(60);
    expect(inputs).toBeGreaterThanOrEqual(59);
    expect(inputs).toBeLessThanOrEqual(60);
    expect(steps).toHaveLength(inputs);
    expect(steps.every(dt => dt === STEP)).toBe(true);
    expect(draws).toBeGreaterThanOrEqual(capped ? 23 : 60);
    expect(draws).toBeLessThanOrEqual(capped ? 24 : 60);
    expect(document.title).toBe("ready");
  } finally { clock.mockRestore(); }
});

/** Drives the real loop at ?fps=24 with display callbacks at the given times (ms after the loop starts). */
function capped(times: number[]) {
  Object.defineProperty(globalThis, "location", { configurable: true, value: { search: "?fps=24" } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { title: "starting" } });
  let now = 0, tick = () => {}, draws = 0, steps = 0, inputs = 0;
  const clock = spyOn(performance, "now").mockImplementation(() => now);
  try {
    const stage = {
      engine: { runRenderLoop: (callback: () => void) => { tick = callback; } },
      physics: { step: () => { steps++; } },
      draw: () => { draws++; }, paused: false, timeScale: 1,
    } as unknown as Stage;
    run(stage, () => { inputs++; }, () => {});
    for (const time of times) { now = time; tick(); }
  } finally { clock.mockRestore(); }
  return { draws, steps, inputs };
}
const callbacks = (count: number, at: (i: number) => number) => Array.from({ length: count }, (_, i) => at(i + 1));

test("a 24 Hz display with half a millisecond of jitter gets a picture on every callback", () => {
  const { draws, steps, inputs } = capped(callbacks(720, i => i * 1000 / 24 + (i % 2 ? 0.5 : -0.5)));
  expect(draws).toBe(720);
  expect(steps).toBeGreaterThanOrEqual(1799);
  expect(steps).toBeLessThanOrEqual(1800);
  expect(inputs).toBe(steps);
});

test("exact 24 Hz callbacks each get a picture", () => {
  expect(capped(callbacks(720, i => i * 1000 / 24)).draws).toBe(720);
});

for (const hz of [30, 60, 120, 144]) test(`a ${hz} Hz display gets 24 pictures a second over half a minute`, () => {
  const { draws, steps } = capped(callbacks(30 * hz, i => i * 1000 / hz));
  expect(draws).toBeGreaterThanOrEqual(719);
  expect(draws).toBeLessThanOrEqual(721);
  expect(steps).toBeGreaterThanOrEqual(1799);
});

test("a jittery 60 Hz display still averages 24 pictures a second", () => {
  const { draws } = capped(callbacks(1800, i => i * 1000 / 60 + ((i * 7919) % 5 - 2)));
  expect(draws).toBeGreaterThanOrEqual(718);
  expect(draws).toBeLessThanOrEqual(722);
});

test("after a one-second stall a 60 Hz display resumes at 24 pictures a second without a burst", () => {
  const before = callbacks(60, i => i * 1000 / 60), after = callbacks(60, i => 2000 + i * 1000 / 60);
  const { draws } = capped([...before, ...after]);
  expect(draws).toBeGreaterThanOrEqual(47);
  expect(draws).toBeLessThanOrEqual(49);
});
