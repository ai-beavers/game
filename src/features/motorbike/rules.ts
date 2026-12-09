// When the beaver can get on its Motorbike: plain facts in, yes or no out, so it can be tested alone (rules.test.ts).

/** What the player is doing as the ride input goes down. riding: on any ride (the canoe, the Hoverboard, the Plane);
 *  carrying: a stick in its paws; holding: a good in its paw;
 *  busy: picking up, putting down, gnawing or building. */
export interface Facts { riding: boolean; carrying: boolean; holding: boolean; busy: boolean; grounded: boolean; afloat: boolean; diving: boolean }

/** On dry ground, on no ride, with empty paws: the Motorbike only ever appears there. */
export const canGetOn = (f: Facts) => !f.riding && !f.carrying && !f.holding && !f.busy && f.grounded && !f.afloat && !f.diving;
