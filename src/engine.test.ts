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
