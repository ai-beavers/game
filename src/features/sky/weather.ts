// Weather that comes and goes by itself, as plain numbers: spells of fair, cloudy, rain, fog and now and then a
// portal storm follow each other, and a few amounts ease towards what the spell wants, in an order that looks right:
// clouds thicken before rain falls, rain stops before they break, the ground dries slower than it got wet.
//
//   const weather = newWeather();             fair, and it stays fair for a while
//   stepWeather(weather, dt, Math.random);    once per step of play
//   holdWeather(weather, "rain");             this spell from now on, at full strength at once (for pictures)
//
// The portal storm (GLOSSARY.md) only ever follows heavy rain: its rings open once clouds and rain are full and close
// before the rain eases. It is for show: nothing but the picture and the sound reads its amount.
export type Kind = "fair" | "cloudy" | "rain" | "fog" | "portal";
export const KINDS: Kind[] = ["fair", "cloudy", "rain", "fog", "portal"];

export interface Weather {
  kind: Kind;
  /** Seconds until the next spell; Infinity while held. */
  left: number;
  /** 0 … 1 each. clouds: 0 is the fair sky of the tuned afternoon, 1 overcast. */
  clouds: number; rain: number; fog: number; wind: number;
  /** 0 … 1, how far the portal storm's rings are open. */
  portal: number;
  /** 0 … 1, how wet the ground is: follows the rain, slowly. */
  wet: number;
}

type Amounts = Pick<Weather, "clouds" | "rain" | "fog" | "wind" | "portal">;
const WANTS: Record<Kind, Amounts> = {
  fair: { clouds: 0, rain: 0, fog: 0, wind: 0.25, portal: 0 },
  cloudy: { clouds: 0.7, rain: 0, fog: 0, wind: 0.5, portal: 0 },
  rain: { clouds: 1, rain: 1, fog: 0.25, wind: 0.85, portal: 0 },
  fog: { clouds: 0.4, rain: 0, fog: 1, wind: 0.05, portal: 0 },
  portal: { clouds: 1, rain: 1, fog: 0.25, wind: 1, portal: 1 },
};
// Per second, how fast each amount may change.
const RATE = { clouds: 1 / 45, rain: 1 / 20, fog: 1 / 40, wind: 1 / 25, portal: 1 / 14, wetUp: 1 / 30, wetDown: 1 / 150 };
// What may follow what, with weights: rain comes only out of clouds, fog only out of fair weather, a portal storm
// only out of rain, and seldom (its weight is the tuning number for how rare it is); it always passes into cloud.
const NEXT: Record<Kind, [Kind, number][]> = {
  fair: [["fair", 2], ["cloudy", 3], ["fog", 1]],
  cloudy: [["rain", 3], ["fair", 2], ["cloudy", 1]],
  rain: [["cloudy", 3], ["portal", 1]],
  fog: [["fair", 1]],
  portal: [["cloudy", 1]],
};
const LENGTH: Record<Kind, [number, number]> = { fair: [150, 300], cloudy: [70, 150], rain: [90, 180], fog: [70, 130], portal: [60, 120] };

export const newWeather = (): Weather => ({ kind: "fair", left: 240, ...WANTS.fair, wet: 0 });

export function nextKind(kind: Kind, random: () => number): Kind {
  const choices = NEXT[kind], total = choices.reduce((sum, [, w]) => sum + w, 0);
  let pick = random() * total;
  for (const [next, weight] of choices) if ((pick -= weight) < 0) return next;
  return choices[choices.length - 1]![0];
}

const toward = (value: number, goal: number, step: number) => value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step);

export function stepWeather(w: Weather, dt: number, random: () => number) {
  if ((w.left -= dt) <= 0) {
    w.kind = nextKind(w.kind, random);
    const [a, b] = LENGTH[w.kind];
    w.left = a + random() * (b - a);
  }
  const want = WANTS[w.kind];
  // Rain waits for the clouds to close, the portals for clouds and rain to be nearly full; the rain waits for the
  // portals to close before it eases, the clouds for the rain to stop before they break.
  const portal = w.clouds > 0.95 && w.rain > 0.95 ? want.portal : 0;
  const rain = w.clouds > 0.85 ? Math.max(want.rain, w.portal > 0 ? 1 : 0) : 0;
  w.clouds = toward(w.clouds, Math.max(want.clouds, Math.min(1, w.rain * 3)), RATE.clouds * dt);
  w.rain = toward(w.rain, rain, RATE.rain * dt);
  w.fog = toward(w.fog, want.fog, RATE.fog * dt);
  w.wind = toward(w.wind, Math.max(want.wind, w.rain * 0.8, w.portal), RATE.wind * dt);
  w.portal = toward(w.portal, portal, RATE.portal * dt);
  w.wet = toward(w.wet, w.rain > 0.2 ? 1 : 0, (w.rain > 0.2 ? RATE.wetUp : RATE.wetDown) * dt);
  return w;
}

/** This spell, held until another is held or release() is called; amounts jump to it. */
export function holdWeather(w: Weather, kind: Kind) {
  Object.assign(w, WANTS[kind], { kind, left: Infinity, wet: kind === "rain" || kind === "portal" ? 1 : 0 });
  return w;
}
/** Weather by itself again: a held spell lasts a minute more, a held portal storm only a few seconds, so it closes soon. */
export const releaseWeather = (w: Weather) => void (w.left = w.kind === "portal" ? 6 : 60);
