// The Organizers board as the world shows it: a whiteboard on two wooden posts by the path near the spawn (place.ts), a
// thin grey frame round its white face and a marker tray under it. The face is a dynamic texture drawn as real text in
// dark-blue marker: the AI Beavers logo (its name) at the top, then the list (list.ts) in columns, grouped by lodge
// (layout.ts): the lodge as a heading, then its names in dark marker blue side by side under it, a faded dot between
// two, as large as the face allows. The list's links are not drawn: too small to read from the path. Lit by the scene
// like the Top-ten board (src/features/top-ten/board.ts). Its face hangs over every
// beaver's head: only its two posts are solid, each a thin round collider, and whatever walks goes under the face.
// Drawn once, when the logo and the face's font are there: nothing on it changes during play.
//
//   const board = createBoard(stage, world)    board.show(entries).then(drawn) · board.light(dark) each picture
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import logoPng from "../../../assets/logo.png" with { type: "file" };
import type { World } from "../../contracts.ts";
import type { Stage } from "../../engine.ts";
import { cylinder } from "../../physics.ts";
import { material } from "../../world/models.ts";
import { FONT } from "../hud/style.ts";
import { faceLight } from "../shop/calendar.ts";
import { NIGHT_DULL } from "../top-ten/board.ts";
import { fit } from "./layout.ts";
import type { Organizer } from "./list.ts";
import { BOARD, DEPTH, POST_AT, POST_R, posts as postsAt } from "./place.ts";

const { width: WIDTH, height: HEIGHT, lift: LIFT } = BOARD;
const PX = 4096, PY = Math.round(PX * HEIGHT / WIDTH); // texture, the board's proportions
export const TITLE = "AI BEAVERS", SUBTITLE = "organizers";
/** Columns of lodges on the face. */
export const COLUMNS = 4;
/** The marker's dark blue: the writing, and the marker lying in the tray. */
const MARKER_HEX = 0x1f3a8a, MARKER = `#${MARKER_HEX.toString(16).padStart(6, "0")}`;
const FADED = "#4a5f9e", BOARD_WHITE = "#f6f8f9";
/** What the face shows of an entry: its lodge and name (the list's link is not drawn). */
export interface Shown { lodge: string; name: string }

/** A little tilt and shift per line, the same every time, as a hand writes. */
const hand = (i: number) => ({ tilt: Math.sin(i * 2.7 + 1) * 0.006, dx: Math.sin(i * 4.1) * 4 });

/** Draws the face; returns the entries in the order it wrote them. */
function draw(texture: DynamicTexture, entries: readonly Organizer[], logo: HTMLImageElement | undefined) {
  const g = texture.getContext() as CanvasRenderingContext2D;
  g.setTransform(-1, 0, 0, 1, PX, 0); // a plane turned to face out shows it mirrored (as the Calendar board's)
  g.fillStyle = BOARD_WHITE; g.fillRect(0, 0, PX, PY);
  // The faint grey of earlier writing wiped off, as on any whiteboard in use.
  g.fillStyle = "rgba(120, 130, 150, 0.04)";
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.ellipse(PX * (0.08 + 0.11 * i), PY * (0.3 + 0.45 * Math.abs(Math.sin(i * 1.9))), 380 + 90 * Math.sin(i), 110, Math.sin(i * 3) * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  const pad = 70, head = 215; // px on the texture
  g.textBaseline = "middle"; g.fillStyle = MARKER;
  // The logo at the top, with AI BEAVERS in its own letters, tinted in the marker's blue (the file is white on clear)
  // on a canvas of its own; the name written out in its place where the logo could not be loaded.
  const y = 98;
  if (logo) {
    const logoH = 165, logoW = Math.round(logoH * logo.width / logo.height);
    const tint = new OffscreenCanvas(logoW, logoH), t = tint.getContext("2d")!;
    t.drawImage(logo, 0, 0, logoW, logoH);
    t.globalCompositeOperation = "source-in"; t.fillStyle = MARKER; t.fillRect(0, 0, logoW, logoH);
    g.drawImage(tint, (PX - logoW) / 2 - 170, y - logoH / 2);
    g.fillStyle = FADED; g.font = `800 92px ${FONT}`; g.textAlign = "left";
    g.fillText(SUBTITLE, (PX + logoW) / 2 - 140, y + 42);
  } else {
    g.textAlign = "center"; g.font = `900 150px ${FONT}`;
    g.fillText(`${TITLE} ${SUBTITLE}`, PX / 2, y);
  }
  g.strokeStyle = MARKER; g.lineWidth = 8; g.lineCap = "round";
  g.beginPath(); g.moveTo(pad + 60, head - 26); g.quadraticCurveTo(PX / 2, head - 14, PX - pad - 60, head - 30); g.stroke();
  // The lodges in columns: each lodge a heading, then its names side by side in rows, as large as the face allows.
  const columnWidth = (PX - 2 * pad) / COLUMNS, inner = columnWidth - 56 - 26; // the names' indent and hand's shift
  const width = (weight: number) => (text: string, px: number) => { g.font = `${weight} ${px}px ${FONT}`; return g.measureText(text).width; };
  const laid = fit(entries, { columns: COLUMNS, width: COLUMNS * inner, height: PY - head - 30 }, width(800), width(900));
  const { size, row, gap, heading } = laid;
  const drawn: Shown[] = [];
  let line = 0;
  laid.columns.forEach((col, c) => {
    const left = pad + columnWidth * c + 28;
    let top = head + 8;
    for (const { lodge, rows } of col) {
      const at = top + heading.line / 2;
      g.textAlign = "left"; g.fillStyle = FADED; g.font = `900 ${heading.size}px ${FONT}`;
      g.fillText(lodge, left, at);
      g.strokeStyle = FADED; g.lineWidth = 5;
      const w = g.measureText(lodge).width;
      g.beginPath(); g.moveTo(left, at + heading.size * 0.55); g.lineTo(left + w, at + heading.size * 0.58); g.stroke();
      top += heading.line;
      for (const people of rows) {
        let x = left + 22;
        g.fillStyle = MARKER; g.font = `800 ${size}px ${FONT}`;
        for (const e of people) {
          const { tilt, dx } = hand(line++);
          if (x > left + 22) { g.fillStyle = FADED; g.textAlign = "center"; g.fillText("·", x - gap / 2, top + row / 2); g.textAlign = "left"; g.fillStyle = MARKER; }
          g.save(); g.translate(x + dx, top + row / 2); g.rotate(tilt); g.fillText(e.name, 0, 0); g.restore();
          x += g.measureText(e.name).width + gap; // a dot between two names, so that two read as two people
          drawn.push({ lodge: e.lodge, name: e.name });
        }
        top += row;
      }
    }
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
  texture.update(true);
  return drawn;
}

export function createBoard(stage: Stage, world: World) {
  const { scene } = stage, ground = world.heightAt(BOARD.x, BOARD.z);
  const node = new TransformNode("organizers", scene);
  node.position.set(BOARD.x, ground - 0.02, BOARD.z);
  node.rotation.y = BOARD.yaw; // local +z: out of its face
  node.computeWorldMatrix(true);

  // Each post down to its own ground (it rises a little along the board), a little into it.
  const posts: Mesh[] = [], top = LIFT + HEIGHT + 0.12;
  postsAt().forEach(({ x, z }, i) => {
    const foot = world.heightAt(x, z) - ground - 0.1;
    const post = MeshBuilder.CreateCylinder("organizers-post", { height: top - foot, diameter: 2 * POST_R, tessellation: 8 }, scene);
    post.position.set((i ? 1 : -1) * POST_AT, (top + foot) / 2, -DEPTH / 2);
    posts.push(post);
    // Solid from its own ground to the top of the board: all of it that stops anything.
    const base = ground + foot;
    stage.physics.fixed(cylinder(scene, (ground + top - base) / 2, POST_R, { x, y: (base + ground + top) / 2, z }), undefined, 0.9);
  });
  const wood = Mesh.MergeMeshes(posts, true)!;
  wood.name = "organizers-posts"; wood.material = material(scene, "organizers-posts", 0x6b4a2e); wood.parent = node;
  // The thin grey frame round the face, and the tray under it with a marker lying in it.
  const parts: Mesh[] = [];
  const t = 0.04;
  for (const [w, h, x, y] of [[WIDTH + 2 * t, t, 0, LIFT + HEIGHT + t / 2], [WIDTH + 2 * t, t, 0, LIFT - t / 2],
    [t, HEIGHT, -WIDTH / 2 - t / 2, LIFT + HEIGHT / 2], [t, HEIGHT, WIDTH / 2 + t / 2, LIFT + HEIGHT / 2]] as const) {
    const bar = MeshBuilder.CreateBox("organizers-frame", { width: w, height: h, depth: 0.05 }, scene);
    bar.position.set(x, y, 0.005);
    parts.push(bar);
  }
  const tray = MeshBuilder.CreateBox("organizers-tray", { width: WIDTH * 0.5, height: 0.025, depth: 0.09 }, scene);
  tray.position.set(0, LIFT - t - 0.01, 0.05);
  parts.push(tray);
  const frame = Mesh.MergeMeshes(parts, true)!;
  frame.name = "organizers-frame"; frame.material = material(scene, "organizers-frame", 0x9aa0a8); frame.parent = node;
  const marker = MeshBuilder.CreateCylinder("organizers-marker", { height: 0.14, diameter: 0.022, tessellation: 8 }, scene);
  marker.rotation.z = Math.PI / 2;
  marker.position.set(WIDTH * 0.12, LIFT - t + 0.012, 0.06);
  marker.material = material(scene, "organizers-marker", MARKER_HEX); marker.parent = node;
  for (const m of [wood, frame, marker]) { m.isPickable = false; m.receiveShadows = true; }

  const face = MeshBuilder.CreatePlane("organizers-face", { width: WIDTH, height: HEIGHT }, scene);
  const texture = new DynamicTexture("organizers", { width: PX, height: PY }, scene, true);
  texture.anisotropicFilteringLevel = 8; // read at a slant from the path
  const faceMat = new StandardMaterial("organizers-face", scene);
  faceMat.diffuseTexture = texture;
  // No emissive texture: Babylon adds it whole, whatever emissiveColor says, and the white face glows at night.
  faceMat.specularColor.setAll(0.06); // a whiteboard's faint shine
  face.material = faceMat; face.parent = node;
  face.position.set(0, LIFT + HEIGHT / 2, 0.03);
  face.rotation.y = Math.PI; // its face to local +z (the texture is drawn mirrored for this)
  face.isPickable = false; face.receiveShadows = true;
  for (const m of [wood, frame, marker, face]) m.freezeWorldMatrix();

  // The logo and the face's font (the HUD's: round, like a felt marker's hand), before it is drawn; without them it is drawn in the fallback.
  const logo = new Image();
  logo.src = logoPng;
  const ready = Promise.all([
    logo.decode().then(() => logo, () => undefined),
    document.fonts.load(`800 80px ${FONT}`).catch(() => undefined),
    document.fonts.load(`900 80px ${FONT}`).catch(() => undefined),
  ]);

  return {
    /** Draws the entries once the logo and font are there; resolves with what it drew. */
    show: (entries: readonly Organizer[]) => ready.then(([image]) => draw(texture, entries, image)),
    /** By the sky's dark (0 … 1): its own light as the Calendar board's face, and a duller face at night. */
    light(dark: number) {
      faceMat.emissiveColor.setAll(faceLight(dark));
      faceMat.diffuseColor.setAll(1 - NIGHT_DULL * Math.min(1, Math.max(0, dark)));
    },
  };
}
