// The Organizers board as the world shows it: a whiteboard on two wooden posts on the hill by the path near the spawn
// (place.ts), a thin grey frame round its white face and a marker tray under it. The face is a dynamic texture drawn as
// real text in dark-blue marker: the AI Beavers logo (its name) at the top, then one row per entry of the list (list.ts),
// the name large and the link smaller under it; two columns once there are more than four. Lit by the scene like the
// Top-ten board (src/features/top-ten/board.ts); a collider over its width keeps the beaver out of it. Drawn once, when
// the logo and the face's font are there: nothing on it changes while the game is played.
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
import { box } from "../../physics.ts";
import { material } from "../../world/models.ts";
import { FONT } from "../hud/style.ts";
import { faceLight } from "../shop/calendar.ts";
import { NIGHT_DULL } from "../top-ten/board.ts";
import type { Organizer } from "./list.ts";
import { BOARD, DEPTH } from "./place.ts";

const { width: WIDTH, height: HEIGHT, lift: LIFT } = BOARD;
const PX = 1536, PY = Math.round(PX * HEIGHT / WIDTH); // texture, the board's proportions
export const TITLE = "AI BEAVERS", SUBTITLE = "organizers";
/** The marker's dark blue: the writing, and the marker lying in the tray. */
const MARKER_HEX = 0x1f3a8a, MARKER = `#${MARKER_HEX.toString(16).padStart(6, "0")}`;
const FADED = "#5b6fae", BOARD_WHITE = "#f6f8f9";

/** The font size (px, at most `size`) at which `text` fits in `width`. */
function fitted(g: CanvasRenderingContext2D, text: string, weight: number, size: number, width: number) {
  g.font = `${weight} ${size}px ${FONT}`;
  const w = g.measureText(text).width;
  return w <= width ? size : Math.floor(size * width / w);
}

/** A little tilt and shift per line, the same every time, as a hand writes. */
const hand = (i: number) => ({ tilt: Math.sin(i * 2.7 + 1) * 0.012, dx: Math.sin(i * 4.1) * 6 });

function draw(texture: DynamicTexture, entries: readonly Organizer[], logo: HTMLImageElement | undefined) {
  const g = texture.getContext() as CanvasRenderingContext2D;
  g.setTransform(-1, 0, 0, 1, PX, 0); // a plane turned to face out shows it mirrored (as the Calendar board's)
  g.fillStyle = BOARD_WHITE; g.fillRect(0, 0, PX, PY);
  // The faint grey of earlier writing wiped off, as on any whiteboard in use.
  g.fillStyle = "rgba(120, 130, 150, 0.045)";
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.ellipse(PX * (0.12 + 0.13 * i), PY * (0.3 + 0.45 * Math.abs(Math.sin(i * 1.9))), 170 + 40 * Math.sin(i), 50, Math.sin(i * 3) * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  const pad = 70, head = 290; // px on the texture
  g.textBaseline = "middle"; g.fillStyle = MARKER;
  // The logo at the top: the name AI BEAVERS as its own letters, tinted in the marker's blue (the file is white on
  // clear) on a canvas of its own; the name written out in its place where the logo could not be loaded.
  const y = 100;
  if (logo) {
    const logoH = 165, logoW = Math.round(logoH * logo.width / logo.height);
    const tint = new OffscreenCanvas(logoW, logoH), t = tint.getContext("2d")!;
    t.drawImage(logo, 0, 0, logoW, logoH);
    t.globalCompositeOperation = "source-in"; t.fillStyle = MARKER; t.fillRect(0, 0, logoW, logoH);
    g.drawImage(tint, (PX - logoW) / 2, y - logoH / 2 - 4);
  } else {
    g.textAlign = "center"; g.font = `900 120px ${FONT}`;
    g.fillText(TITLE, PX / 2, y);
  }
  g.fillStyle = FADED; g.font = `800 56px ${FONT}`; g.textAlign = "center";
  g.fillText(SUBTITLE, PX / 2, y + 118);
  g.strokeStyle = MARKER; g.lineWidth = 7; g.lineCap = "round";
  g.beginPath(); g.moveTo(pad + 40, head - 12); g.quadraticCurveTo(PX / 2, head - 2, PX - pad - 40, head - 16); g.stroke();
  // One row per entry: the name large, the link smaller under it; two columns once there are more than four.
  const columns = entries.length > 4 ? 2 : 1, perColumn = Math.ceil(entries.length / columns) || 1;
  const columnWidth = (PX - 2 * pad) / columns, row = Math.min(190, (PY - head - 40) / perColumn);
  const top = head + 30 + (PY - head - 40 - row * perColumn) / 2;
  entries.forEach((e, i) => {
    const column = Math.floor(i / perColumn), r = i % perColumn, { tilt, dx } = hand(i);
    const cx = pad + columnWidth * (column + 0.5) + dx, cy = top + row * (r + 0.5), inner = columnWidth - 50;
    g.save();
    g.translate(cx, cy); g.rotate(tilt);
    g.textAlign = "center"; g.fillStyle = MARKER;
    g.font = `800 ${fitted(g, e.name, 800, Math.round(row * 0.46), inner)}px ${FONT}`;
    g.fillText(e.name, 0, -row * 0.14);
    g.fillStyle = FADED;
    g.font = `700 ${fitted(g, e.link, 700, Math.round(row * 0.3), inner)}px ${FONT}`;
    g.fillText(e.link, 0, row * 0.27);
    g.restore();
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
  texture.update(true);
}

export function createBoard(stage: Stage, world: World) {
  const { scene } = stage, ground = world.heightAt(BOARD.x, BOARD.z);
  const node = new TransformNode("organizers", scene);
  node.position.set(BOARD.x, ground - 0.02, BOARD.z);
  node.rotation.y = BOARD.yaw; // local +z: out of its face
  node.computeWorldMatrix(true);

  const posts: Mesh[] = [];
  for (const side of [-1, 1]) {
    const post = MeshBuilder.CreateCylinder("organizers-post", { height: LIFT + HEIGHT + 0.2, diameter: 0.1, tessellation: 8 }, scene);
    post.position.set(side * (WIDTH / 2 - 0.2), (LIFT + HEIGHT + 0.2) / 2 - 0.05, -0.07);
    posts.push(post);
  }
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

  // Solid from the ground to over the beaver's head, the whole width of the board.
  stage.physics.fixed(box(scene, WIDTH / 2 + 0.05, (LIFT + HEIGHT) / 2, DEPTH / 2, { x: BOARD.x, y: ground + (LIFT + HEIGHT) / 2, z: BOARD.z },
    node.absoluteRotationQuaternion.clone()), undefined, 0.9);

  // The logo and the face's font (the HUD's Nunito: round, like a felt marker's hand), before it is drawn; without them it is drawn in the fallback.
  const logo = new Image();
  logo.src = logoPng;
  const ready = Promise.all([
    logo.decode().then(() => logo, () => undefined),
    document.fonts.load(`800 80px Nunito`).catch(() => undefined),
  ]);

  return {
    /** Draws the entries once the logo and font are there; resolves with what it drew. */
    show: (entries: readonly Organizer[]) => ready.then(([image]) => { draw(texture, entries, image); return entries; }),
    /** By the sky's dark (0 … 1): its own light as the Calendar board's face, and a duller face at night. */
    light(dark: number) {
      faceMat.emissiveColor.setAll(faceLight(dark));
      faceMat.diffuseColor.setAll(1 - NIGHT_DULL * Math.min(1, Math.max(0, dark)));
    },
  };
}
