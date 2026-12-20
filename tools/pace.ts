// Measures the game's frame pacing and CPU on this machine: one pinned scenario, several runs, numbers as JSON.
//
//   bun tools/pace.ts [url] [--scenario idle|walk|tour] [--fps 24|0] [--runs 3] [--warmup 5000] [--sample 20000]
//                     [--quality high] [--station "First steps"] [--params "&engine=webgpu"] [--out pace.json]
//
// url is a game served by this machine, best the production build (NODE_ENV=production bun server.ts); default
// http://127.0.0.1:5180/. The page opens at 1366 × 772 on a fixed picture (`?play&hour=13&clock=stop&weather=fair&mute`),
// with `fps=24` when --fps is 24 (the stream's limit) and nothing for 0 (uncapped). Scenarios:
//   idle   the beaver stands at the spawn: the control
//   walk   the same 4-second pattern of held keys, over and over (forward, back, and both with a turn)
//   tour   the live tour in real time (`tour&station=…`), as the stream plays it
// --params adds switches to the address as they are, for comparing one change against the same build without it.
// After the warm-up the page counts, for the sample: display callbacks, pictures drawn (stage.draw), their intervals
// (median, p95, gaps above two picture periods), the loop's CPU per phase (physics, updates, the draw and its active
// meshes and render targets), and Chrome's own renderer main-thread time where the DevTools protocol allows it (a
// local Chrome: yes; the look service lent to a sandbox: no, the loop's CPU is then all there is).
// The instruments are put into the measuring page only: the game itself has no diagnostic code and shows nothing.
// Each run prints one `[pace] {…}` line; --out writes all runs, the medians across them, the build and the host.
import { execSync } from "node:child_process";
import { cpus, freemem, loadavg, totalmem } from "node:os";
import { openChrome } from "./chrome.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args.splice(at, 2)[1]!;
};
const scenario = option("scenario", "idle"), fps = Number(option("fps", "24")), runs = Number(option("runs", "3"));
const warmup = Number(option("warmup", "5000")), sample = Number(option("sample", "20000")), quality = option("quality", "high");
const station = option("station", "First steps"), extra = option("params", ""), out = option("out", "");
const base = args[0] ?? "http://127.0.0.1:5180/";
if (!["idle", "walk", "tour"].includes(scenario)) throw new Error(`--scenario idle|walk|tour, not ${scenario}`);
const WIDTH = 1366, HEIGHT = 772;

const url = new URL(base);
url.search = "?play&hour=13&clock=stop&weather=fair&mute";
url.searchParams.set("quality", quality);
if (fps) url.searchParams.set("fps", String(fps));
if (scenario === "tour") { url.searchParams.set("tour", ""); url.searchParams.set("station", station); }
const address = url.toString().replace(/=(?=&|$)/g, "") + extra; // --params: more switches, for an A/B of one change

// Put into the page before any of its code: times every display callback, and once the game is there its draws,
// physics steps and the phases of scene.render. Nothing is counted until __pace.start().
const INSTRUMENTS = `(() => {
  const now = () => performance.now();
  const pace = window.__pace = { on: false, callbacks: 0, loop: 0, longest: 0, physics: 0, draw: 0, meshes: 0, targets: 0,
    draws: [], since: 0, wrapped: false, long: 0,
    start() { Object.assign(this, { on: true, callbacks: 0, loop: 0, longest: 0, physics: 0, draw: 0, meshes: 0, targets: 0, draws: [], long: 0, since: now() }); },
    wrap(game) {
      if (this.wrapped || !game) return this.wrapped;
      const stage = game.stage, draw = stage.draw, step = stage.physics.step.bind(stage.physics), scene = stage.scene;
      stage.draw = () => { const t = now(); draw(); if (pace.on) { pace.draw += now() - t; pace.draws.push(t); } };
      stage.physics.step = (dt) => { const t = now(); step(dt); if (pace.on) pace.physics += now() - t; };
      let mark = 0;
      scene.onBeforeActiveMeshesEvaluationObservable.add(() => { mark = now(); });
      scene.onAfterActiveMeshesEvaluationObservable.add(() => { if (pace.on) pace.meshes += now() - mark; });
      let target = 0;
      scene.onBeforeRenderTargetsRenderObservable.add(() => { target = now(); });
      scene.onAfterRenderTargetsRenderObservable.add(() => { if (pace.on) pace.targets += now() - target; });
      return this.wrapped = true;
    },
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => raf((time) => {
    const t = now();
    try { callback(time); } finally {
      if (pace.on) { const spent = now() - t; pace.callbacks++; pace.loop += spent; pace.longest = Math.max(pace.longest, spent); }
    }
  });
  try { new PerformanceObserver((list) => { if (pace.on) pace.long += list.getEntries().length; })
    .observe({ type: "long-animation-frame", buffered: false }); } catch {}
})()`;

// The walk: held keys in a pattern that brings the beaver back to where it started.
const WALK: [string[], number][] = [[["KeyW"], 1000], [["KeyS"], 1000], [["KeyW", "KeyA"], 1000], [["KeyS", "KeyA"], 1000]];
const keyOf = (code: string) => ({ code, key: code.replace(/^Key/, "").toLowerCase() });

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const median = (values: number[]) => quantile(values, 0.5);
function quantile(values: number[], q: number) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}
const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;

async function measure(run: number) {
  const page = await openChrome(WIDTH, HEIGHT);
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: INSTRUMENTS });
    page.failed = false;
    await page.send("Performance.enable", { timeDomain: "threadTicks" });
    const metrics = !page.failed; // the look service lent to a sandbox does not allow them
    await page.send("Page.navigate", { url: address });
    for (const end = Date.now() + 60_000; !/\bready\b/.test(String(await page.evaluate("document.title")));) {
      if (Date.now() > end) throw new Error("the page never got ready");
      await sleep(100);
    }
    if (!(await page.evaluate("__pace.wrap(window.game)"))) throw new Error("no window.game to measure");
    // The address as the page has it: the look service lent to a sandbox adds fps=24 to every page it opens.
    const served: string = await page.evaluate("location.search");
    const cap = new URLSearchParams(served).get("fps") === "24" ? 24 : 0;
    if (cap !== fps) console.error(`[pace] asked for ${fps ? `fps=${fps}` : "no cap"}, the page has ${served}: measured as it is`);
    let walking = scenario === "walk";
    const walk = (async () => {
      for (let i = 0; walking; i++) {
        const [codes, hold] = WALK[i % WALK.length]!;
        for (const code of codes) await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...keyOf(code) });
        await sleep(hold);
        for (const code of codes) await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...keyOf(code) });
      }
    })();
    await sleep(warmup);
    const task = async () => metrics ? Object.fromEntries(((await page.send("Performance.getMetrics")).metrics ?? [])
      .map(({ name, value }: { name: string; value: number }) => [name, value])) : {};
    const before = await task();
    await page.evaluate("__pace.start()");
    await sleep(sample);
    const taken = await page.evaluate(`(() => { const p = __pace; p.on = false;
      return { ...p, draws: p.draws, seconds: (performance.now() - p.since) / 1000,
        stepped: window.tour ? { round: tour.round, results: tour.results?.length } : undefined }; })()`);
    const after = await task();
    walking = false;
    await walk;
    const seconds: number = taken.seconds, draws: number[] = taken.draws;
    if (draws.length < 2) throw new Error(`${draws.length} pictures in ${seconds.toFixed(1)} s: the page reloaded or stopped drawing`);
    const intervals = draws.slice(1).map((t, i) => t - draws[i]!);
    const period = cap ? 1000 / cap : median(intervals);
    const perSecond = (ms: number) => round(ms / seconds);
    const renderer = metrics && after.TaskDuration !== undefined
      ? { taskMsPerS: round((after.TaskDuration - before.TaskDuration) * 1000 / seconds), scriptMsPerS: round((after.ScriptDuration - before.ScriptDuration) * 1000 / seconds), source: "Performance.getMetrics" }
      : { source: "unavailable here (the look service): the loop's CPU below is the page's measure" };
    const result = {
      run, scenario, fps: cap || "uncapped", ...(cap !== fps ? { capOverridden: served } : {}), quality, seconds: round(seconds),
      callbacks: taken.callbacks, pictures: draws.length, picturesPerS: round(draws.length / seconds),
      intervalMs: { median: round(median(intervals)), p95: round(quantile(intervals, 0.95)), max: round(Math.max(...intervals)),
        gapsOverTwoPeriods: intervals.filter((ms) => ms > 2 * period).length },
      cpuMsPerS: { loop: perSecond(taken.loop), physics: perSecond(taken.physics), draw: perSecond(taken.draw),
        drawActiveMeshes: perSecond(taken.meshes), drawRenderTargets: perSecond(taken.targets),
        updates: perSecond(taken.loop - taken.draw - taken.physics) },
      cpuMsPerPicture: round(taken.draw / Math.max(1, draws.length)),
      longestCallbackMs: round(taken.longest), longAnimationFrames: taken.long, renderer,
      ...(taken.stepped ? { tour: taken.stepped } : {}),
    };
    console.log("[pace]", JSON.stringify(result));
    return result;
  } finally { await page.close(); }
}

function host() {
  const git = (command: string) => { try { return execSync(`git ${command}`, { encoding: "utf8" }).trim(); } catch { return "?"; } };
  return {
    build: { commit: git("rev-parse --short HEAD"), dirty: git("status --porcelain") !== "", url: address },
    host: { cpu: cpus()[0]?.model, cores: cpus().length, loadAverage: loadavg().map((v) => round(v)), freeMemoryGB: round(freemem() / 2 ** 30),
      totalMemoryGB: round(totalmem() / 2 ** 30), at: new Date().toISOString() },
  };
}

const before = host();
// The served bundle: a production build serves hashed chunks, the dev server its own module graph.
const html = await (await fetch(new URL("/", base))).text().catch(() => "");
const bundle = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
const results: Awaited<ReturnType<typeof measure>>[] = [];
for (let run = 1; run <= runs; run++) results.push(await measure(run));
const pick = (get: (r: (typeof results)[number]) => number) => round(median(results.map(get)));
const summary = {
  picturesPerS: pick((r) => r.picturesPerS), intervalMedianMs: pick((r) => r.intervalMs.median), intervalP95Ms: pick((r) => r.intervalMs.p95),
  gapsOverTwoPeriods: pick((r) => r.intervalMs.gapsOverTwoPeriods), loopCpuMsPerS: pick((r) => r.cpuMsPerS.loop),
  drawCpuMsPerS: pick((r) => r.cpuMsPerS.draw), physicsCpuMsPerS: pick((r) => r.cpuMsPerS.physics), updatesCpuMsPerS: pick((r) => r.cpuMsPerS.updates),
  rendererTaskMsPerS: results.every((r) => "taskMsPerS" in r.renderer) ? pick((r) => (r.renderer as { taskMsPerS: number }).taskMsPerS) : null,
};
const report = { ...before, bundle, setup: { scenario, fps: fps || "uncapped", quality, viewport: `${WIDTH}x${HEIGHT}`, warmupMs: warmup, sampleMs: sample, runs },
  hostAfter: host().host, summary, results };
console.log("[pace] summary", JSON.stringify(summary));
if (out) await Bun.write(out, JSON.stringify(report, null, 2));
