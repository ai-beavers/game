// Register the GLB skeleton animation dependencies before Bun loads the model.
import "@babylonjs/core/Animations/animatable.js";
import "@babylonjs/core/Animations/animationGroup.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import "@babylonjs/loaders/glTF/2.0/glTFLoader.js";
import "@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_specular.js";
import "@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp.js"; // the textures of both glb files (tools/blender)
import "@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization.js"; // their normals, uvs, weights as integers
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { ExtrudeShape } from "@babylonjs/core/Meshes/Builders/shapeBuilder.js";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { CHESTNUT } from "./coat.ts";
import { createCoat } from "./fur.ts";
import beaverGlb from "../../assets/beaver.glb" with { type: "file" };
import logoPng from "../../assets/logo.png" with { type: "file" };
import { BONES, DEFAULT_LOOK, SHIRT_CREAM, type Hair, type LoadBeaver, type Look, type RGB } from "../contracts.ts";

async function shirtTexture(scene: Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const paint = canvas.getContext("2d")!;
  paint.fillStyle = SHIRT_CREAM; // not glaring white
  paint.fillRect(0, 0, 1024, 1024);
  paint.fillStyle = "rgba(0, 0, 0, 0.035)"; // the weave
  for (let y = 0; y < 1024; y += 4) paint.fillRect(0, y, 1024, 2);
  paint.fillStyle = "rgba(0, 0, 0, 0.1)";
  for (let x = 0; x < 1024; x += 10) { paint.fillRect(x, 0, 4, 60); paint.fillRect(x, 990, 4, 34); } // ribbing
  const logo = new Image();
  logo.src = logoPng;
  await logo.decode().then(() => {
    const width = 520, height = width * logo.height / logo.width;
    paint.filter = "invert(1)"; // the logo file is white
    paint.drawImage(logo, 512 - width / 2, 275 - height / 2, width, height);
  }, () => {
    paint.fillStyle = "#101114";
    paint.font = '800 120px "Helvetica Neue", Arial, sans-serif';
    paint.textAlign = "center";
    paint.fillText("BEAVER", 512, 310);
  });
  const texture = new DynamicTexture("shirt print", canvas, scene, true);
  texture.update(false);
  return texture;
}

// The felt hat: a short crown on a thin brim, a band round the crown's foot. One mesh with its colours in the
// vertices: one draw call a beaver. In the head bone's space (y up the head and a little forward, z ahead): on top of
// the head between the ears, tipped back a little and cocked to one side. The brim is narrower than the head.
const FELT = Color3.FromArray(DEFAULT_LOOK.hat), BAND = new Color3(0.8, 0.7, 0.52); // charcoal felt, a warm cream band to go with the shirt and the chestnut coat
const HAT_AT = new Vector3(0, 0.18, 0.005), HAT_TILT = new Vector3(-0.1, 0, 0.18);

function makeHat(scene: Scene, head: TransformNode) {
  const part = (name: string, height: number, top: number, bottom: number, y: number, colour: Color3) => {
    const mesh = CreateCylinder(name, { height, diameterTop: top, diameterBottom: bottom, tessellation: 16 }, scene);
    mesh.position.y = y;
    const n = mesh.getTotalVertices(), colours = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) colours.set([colour.r, colour.g, colour.b, 1], i * 4);
    mesh.setVerticesData(VertexBuffer.ColorKind, colours);
    return mesh;
  };
  const hat = Mesh.MergeMeshes([
    part("brim", 0.01, 0.165, 0.165, 0.005, FELT),
    part("crown", 0.075, 0.088, 0.104, 0.047, FELT),
    part("band", 0.022, 0.103, 0.108, 0.024, BAND),
  ], true)!;
  hat.name = "hat";
  const felt = new PBRMaterial("hat felt", scene);
  felt.albedoColor = Color3.White(); // times the vertex colours
  felt.metallic = 0;
  felt.roughness = 0.95;
  hat.material = felt;
  hat.parent = head;
  hat.position.copyFrom(HAT_AT);
  hat.rotation.copyFrom(HAT_TILT);
  hat.isPickable = false;
  hat.receiveShadows = true; // and so it throws them, as every part of the beaver does (src/light.ts)
  hat.onDisposeObservable.addOnce(() => felt.dispose());
  // The felt's vertices (not the band's), to colour them for an Outfit.
  const colours = Float32Array.from(hat.getVerticesData(VertexBuffer.ColorKind)!);
  hat.setVerticesData(VertexBuffer.ColorKind, colours, true); // updatable from here on
  const isFelt = (i: number) => Math.abs(colours[i * 4]! - FELT.r) < 1e-3 && Math.abs(colours[i * 4 + 1]! - FELT.g) < 1e-3;
  const feltAt = Array.from({ length: colours.length / 4 }, (_, i) => i).filter(isFelt);
  const colourFelt = (c: RGB) => {
    for (const i of feltAt) colours.set(c, i * 4);
    hat.updateVerticesData(VertexBuffer.ColorKind, colours);
  };
  return { hat, colourFelt };
}

/** Gives every vertex of a part one colour, so parts merged into one mesh keep theirs. */
function paint(mesh: Mesh, c: Color3) {
  const n = mesh.getTotalVertices(), colours = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b, 1], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, colours);
  return mesh;
}

// The Shark's hood, worn in the hat's place: a rounded shell over the top and back of the head down to the ears, open
// in front for the eyes, muzzle and whiskers, a dorsal fin standing up from its top and a ring of small teeth round
// the opening. One mesh with its colours in the vertices, like the hat; the shell takes the look's hat colour, the fin
// and the teeth keep their own. In the head bone's space (measured from the coat: the crown 0.19 m up, the ears 0.14 m
// out to each side, the back of the head 0.11 m behind, the eyes at y 0.15, z 0.085), with room for the fur.
const FIN_GREY = new Color3(0.22, 0.25, 0.29), TOOTH = new Color3(0.93, 0.91, 0.86);
const HOOD_AT = new Vector3(0, 0.065, -0.02), HOOD_SIZE = new Vector3(0.17, 0.15, 0.17); // centre and radii of the shell, m
const HOOD_KEEP = 0.6; // of the shell's depth, from the back: the rest is the face's opening
const HOOD_TIP = 0.5; // rad the opening is turned down from straight ahead: over the brow, behind the chin
// The fin's side, [m ahead, m up] from where it stands on the crown: a curved leading edge up to a tip swept back over
// the back of the head, and a hooked trailing edge down from it. Extruded FIN_THICK across.
const FIN_SIDE: [number, number][] = [[0.075, -0.02], [0.06, 0.04], [0.03, 0.1], [-0.01, 0.15], [-0.075, 0.19], [-0.06, 0.13], [-0.05, 0.08], [-0.055, 0.03], [-0.07, -0.02]];
const FIN_THICK = 0.03; // m
const TEETH = 18;
const TOOTH_SIZE = 0.026; // m, each tooth's length and nearly its width

function makeHood(scene: Scene, head: TransformNode) {
  // The shell from a unit sphere cut across: its kept back turned to face behind and up, then stretched to the head.
  const shell = CreateSphere("hood shell", { diameter: 2, segments: 16, slice: HOOD_KEEP, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const shape = Matrix.RotationX(-Math.PI / 2 + HOOD_TIP).multiply(Matrix.Scaling(HOOD_SIZE.x, HOOD_SIZE.y, HOOD_SIZE.z)).multiply(Matrix.Translation(HOOD_AT.x, HOOD_AT.y, HOOD_AT.z));
  shell.bakeTransformIntoVertices(shape);
  paint(shell, Color3.White()); // until a look gives it its colour: the Shark's grey is owned by the shop's rules
  // The fin, standing on the shell's crown.
  const fin = ExtrudeShape("hood fin", {
    shape: FIN_SIDE.map(([ahead, up]) => new Vector3(ahead, up, 0)),
    path: [new Vector3(0, 0, -FIN_THICK / 2), new Vector3(0, 0, FIN_THICK / 2)], cap: Mesh.CAP_ALL, closeShape: true,
  }, scene);
  fin.bakeTransformIntoVertices(Matrix.RotationY(Math.PI / 2).multiply(Matrix.Translation(0, HOOD_AT.y + HOOD_SIZE.y * 0.97, HOOD_AT.z))); // a little into the crown, so no gap shows
  paint(fin, FIN_GREY);
  // The teeth round the rim of the opening, each a small cone pointing in towards the face.
  const ring = 2 * HOOD_KEEP - 1, across = Math.sqrt(1 - ring * ring), mid = Vector3.TransformCoordinates(new Vector3(0, -ring, 0), shape);
  const teeth = Array.from({ length: TEETH }, (_, i) => {
    const a = (i / TEETH) * Math.PI * 2;
    const rim = Vector3.TransformCoordinates(new Vector3(Math.cos(a) * across, -ring, Math.sin(a) * across), shape);
    const inward = mid.subtract(rim).normalize(), size = TOOTH_SIZE;
    const tooth = CreateCylinder("hood tooth", { height: size, diameterTop: 0, diameterBottom: size * 0.7, tessellation: 5 }, scene);
    const turn = Quaternion.Identity();
    Quaternion.FromUnitVectorsToRef(Vector3.Up(), inward, turn);
    const at = rim.add(inward.scale(size * 0.4));
    tooth.bakeTransformIntoVertices(Matrix.Compose(Vector3.One(), turn, at));
    return paint(tooth, TOOTH);
  });
  const shellVertices = shell.getTotalVertices();
  const hood = Mesh.MergeMeshes([shell, fin, ...teeth], true)!;
  hood.name = "hood";
  const cloth = new PBRMaterial("hood cloth", scene);
  cloth.albedoColor = Color3.White(); // times the vertex colours
  cloth.metallic = 0;
  cloth.roughness = 0.85;
  cloth.backFaceCulling = false;
  hood.material = cloth;
  hood.parent = head;
  hood.isPickable = false;
  hood.receiveShadows = true; // and so it throws them, as every part of the beaver does (src/light.ts)
  hood.onDisposeObservable.addOnce(() => cloth.dispose());
  // The shell's vertices come first in the merged mesh: those take the look's colour.
  const colours = Float32Array.from(hood.getVerticesData(VertexBuffer.ColorKind)!);
  hood.setVerticesData(VertexBuffer.ColorKind, colours, true); // updatable from here on
  const colourShell = (c: RGB) => {
    for (let i = 0; i < shellVertices; i++) colours.set(c, i * 4);
    hood.updateVerticesData(VertexBuffer.ColorKind, colours);
  };
  hood.setEnabled(false); // every beaver starts in its hat
  return { hood, colourShell };
}

// The fish hat, worn in the hat's place: a soft cloth fish like the pond's roach (src/features/life/shapes.ts, matched
// by eye: this is cloth, not an animal) lying lengthwise on the crown, its slightly open mouth over the brow, an eye on
// each side, small fins, and its tail fin standing up behind the back of the head. One mesh with its colours in the
// vertices, like the hat; the body takes the look's hat colour (darker along the back, paler down the sides, as a
// roach is), the fins (orange-red), the lips, the mouth and the eyes keep their own. In the head bone's space, sized
// like the hood from the coat (the crown 0.19 m up, the eyes at z 0.085), narrower than the skull.
const FISH_FIN = new Color3(0.62, 0.17, 0.06), FISH_LIP = new Color3(0.42, 0.16, 0.1), FISH_MOUTH = new Color3(0.09, 0.03, 0.03);
const FISH_EYE = new Color3(0.8, 0.78, 0.66), FISH_PUPIL = new Color3(0.02, 0.02, 0.02);
const FISH_AT = new Vector3(0, 0.222, 0.0), FISH_SIZE = new Vector3(0.032, 0.04, 0.12); // the body's centre and radii, m
const FISH_CURL = 0.035; // m the body's rear curls up towards the tail
// The tail fin's side, [m ahead, m up] from the tail's root: a forked fin rising up and back, its upper lobe the tallest.
const TAIL_SIDE: [number, number][] = [[0.012, 0.012], [-0.02, 0.05], [-0.045, 0.1], [-0.054, 0.096], [-0.03, 0.042], [-0.075, 0.012], [-0.068, -0.004], [0.012, -0.012]];
const TAIL_THICK = 0.008; // m

function makeFishHat(scene: Scene, head: TransformNode) {
  const ellipsoid = (name: string, radii: Vector3, at: Vector3, turn: Vector3, colour: Color3, segments = 8) => {
    const m = CreateSphere(name, { diameter: 2, segments }, scene);
    m.bakeTransformIntoVertices(Matrix.Scaling(radii.x, radii.y, radii.z).multiply(Matrix.RotationYawPitchRoll(turn.y, turn.x, turn.z)).multiply(Matrix.Translation(at.x, at.y, at.z)));
    return paint(m, colour);
  };
  // The body: a unit sphere tapered towards the tail, a little fuller ahead, its rear curled up; shaded by its normals.
  const body = CreateSphere("fish hat body", { diameter: 2, segments: 14 }, scene);
  const p = body.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < p.length; i += 3) {
    const z = p[i + 2]!, t = z < 0 ? 1 + z * 0.6 : 1 - z * z * 0.2;
    p[i] = p[i]! * t * FISH_SIZE.x + FISH_AT.x;
    p[i + 1] = p[i + 1]! * t * FISH_SIZE.y + FISH_AT.y + (z < 0 ? FISH_CURL * z * z : 0);
    p[i + 2] = z * FISH_SIZE.z + FISH_AT.z;
  }
  body.updateVerticesData(VertexBuffer.PositionKind, p);
  body.createNormals(false);
  const normals = body.getVerticesData(VertexBuffer.NormalKind)!;
  const shade = Array.from({ length: body.getTotalVertices() }, (_, i) => { const ny = normals[i * 3 + 1]!; return ny > 0 ? 1 - 0.45 * ny : 1 + 0.6 * -ny; });
  paint(body, Color3.White()); // until a look gives it its colour: the Fish's olive-silver is owned by the shop's rules
  const front = FISH_AT.z + FISH_SIZE.z, rear = FISH_AT.z - FISH_SIZE.z;
  // The mouth at the front, slightly open: lips round a dark hollow.
  const lips = CreateTorus("fish hat lips", { diameter: 0.026, thickness: 0.009, tessellation: 12 }, scene);
  lips.bakeTransformIntoVertices(Matrix.Scaling(1, 1, 0.8).multiply(Matrix.RotationX(Math.PI / 2)).multiply(Matrix.Translation(0, FISH_AT.y - 0.004, front - 0.004)));
  paint(lips, FISH_LIP);
  const mouth = ellipsoid("fish hat mouth", new Vector3(0.011, 0.009, 0.004), new Vector3(0, FISH_AT.y - 0.004, front - 0.002), Vector3.Zero(), FISH_MOUTH);
  // An eye each side behind the mouth: a pale ring round a dark pupil.
  const eyes = [-1, 1].flatMap((side) => [
    ellipsoid("fish hat eye", new Vector3(0.006, 0.011, 0.011), new Vector3(side * 0.024, FISH_AT.y + 0.01, FISH_AT.z + 0.075), Vector3.Zero(), FISH_EYE),
    ellipsoid("fish hat pupil", new Vector3(0.004, 0.006, 0.006), new Vector3(side * 0.0285, FISH_AT.y + 0.01, FISH_AT.z + 0.076), Vector3.Zero(), FISH_PUPIL),
  ]);
  // Small fins: one along the back, a pectoral each side behind the eyes, a pelvic pair underneath.
  const fins = [
    ellipsoid("fish hat dorsal", new Vector3(0.003, 0.018, 0.03), new Vector3(0, FISH_AT.y + FISH_SIZE.y + 0.004, FISH_AT.z - 0.01), new Vector3(0.35, 0, 0), FISH_FIN),
    ...[-1, 1].map((side) => ellipsoid("fish hat pectoral", new Vector3(0.018, 0.003, 0.012), new Vector3(side * 0.033, FISH_AT.y - 0.016, FISH_AT.z + 0.035), new Vector3(0, side * 0.6, side * -0.5), FISH_FIN)),
    ...[-1, 1].map((side) => ellipsoid("fish hat pelvic", new Vector3(0.01, 0.003, 0.012), new Vector3(side * 0.018, FISH_AT.y - 0.03, FISH_AT.z - 0.03), new Vector3(0, side * 0.5, side * -0.7), FISH_FIN)),
  ];
  // The tail fin, forked and standing up behind the head, at the end of the curled-up rear.
  const tail = ExtrudeShape("fish hat tail", {
    shape: TAIL_SIDE.map(([ahead, up]) => new Vector3(ahead, up, 0)),
    path: [new Vector3(0, 0, -TAIL_THICK / 2), new Vector3(0, 0, TAIL_THICK / 2)], cap: Mesh.CAP_ALL, closeShape: true,
  }, scene);
  tail.bakeTransformIntoVertices(Matrix.RotationY(-Math.PI / 2).multiply(Matrix.Translation(0, FISH_AT.y + FISH_CURL * 0.92, rear + 0.01))); // the shape's ahead to the head's +z
  paint(tail, FISH_FIN);
  const bodyVertices = body.getTotalVertices();
  const fish = Mesh.MergeMeshes([body, lips, mouth, ...eyes, ...fins, tail], true)!;
  fish.name = "fish hat";
  const cloth = new PBRMaterial("fish hat cloth", scene);
  cloth.albedoColor = Color3.White(); // times the vertex colours
  cloth.metallic = 0;
  cloth.roughness = 0.85;
  fish.material = cloth;
  fish.parent = head;
  fish.isPickable = false;
  fish.receiveShadows = true; // and so it throws them, as every part of the beaver does (src/light.ts)
  fish.onDisposeObservable.addOnce(() => cloth.dispose());
  // The body's vertices come first in the merged mesh: those take the look's colour, shaded.
  const colours = Float32Array.from(fish.getVerticesData(VertexBuffer.ColorKind)!);
  fish.setVerticesData(VertexBuffer.ColorKind, colours, true); // updatable from here on
  const colourBody = (c: RGB) => {
    for (let i = 0; i < bodyVertices; i++) colours.set(c.map((v) => Math.min(1, v * shade[i]!)), i * 4);
    fish.updateVerticesData(VertexBuffer.ColorKind, colours);
  };
  fish.setEnabled(false); // every beaver starts in its hat
  return { fish, colourBody };
}

// The Raccoon outfit's hood, worn in the hat's place: a grey shell over the crown and back of the head, open at the
// face, two round ears with dark rims standing up on top, and a black mask band along its front edge across the brow,
// just above the eyes (which it leaves bare). One mesh with its colours in the vertices, like the hat; the shell takes
// the look's hat colour, the ears and the band keep their own. In the head bone's space, fitted to the coat's skull
// (0.21 m across, the crown 0.183 m up, the brow 0.17 m up at z 0.12, the eyes at y 0.151): the shell is a rounded
// dome a little outside the fur, its rim lowest behind (above the nape) and highest in front (over the brow), never
// sunk under the crown by more than the felt hat's brim is, and narrower than the skull.
const RACCOON_EAR = new Color3(0.035, 0.032, 0.03), RACCOON_EAR_IN = new Color3(0.62, 0.6, 0.57), RACCOON_MASK = new Color3(0.018, 0.017, 0.016);
const RACCOON_AT = new Vector3(0, 0.1, 0.025); // the dome's centre, m
const RACCOON_SIZE = { x: 0.098, y: 0.098, ahead: 0.14, behind: 0.12 }; // its radii, m: across, up, to the front, to the back
const RACCOON_BOX = 0.7; // <1: the dome's sides fuller than an ellipsoid's, as the skull is
const RACCOON_RIM = { behind: 0.153, ahead: 0.172 }; // m up the head its rim runs, at the back and over the brow
const RACCOON_BAND = 0.22; // rad of the dome the mask band covers, up from the front rim
const RACCOON_EARS = { x: 0.056, z: -0.012, up: 0.021, radius: 0.033, flat: 0.009 }; // each ear: out, along, up out of the shell, size, m

function makeRaccoonHood(scene: Scene, head: TransformNode) {
  const R = RACCOON_SIZE, C = RACCOON_AT;
  /** A point on the dome: u round the head (0 ahead, π/2 to the left), phi down from its top, out: m off its surface. */
  const on = (u: number, phi: number, out = 0) => {
    const across = Math.pow(Math.sin(phi), RACCOON_BOX), ahead = Math.cos(u) >= 0 ? R.ahead : R.behind;
    return new Vector3((R.x + out) * across * Math.sin(u), C.y + (R.y + out) * Math.cos(phi), C.z + (ahead + out) * across * Math.cos(u));
  };
  /** Where the rim is, down from the top, round the head: from over the nape to over the brow. */
  const rim = (u: number) => Math.acos((RACCOON_RIM.behind + (RACCOON_RIM.ahead - RACCOON_RIM.behind) * (1 + Math.cos(u)) / 2 - C.y) / R.y);
  /** A patch of the dome as a mesh: around from u0 to u1, down from phi0(u) to phi1(u), out off the surface. */
  const patch = (name: string, u0: number, u1: number, phi0: (u: number) => number, phi1: (u: number) => number, out: number, rings: number, closed: boolean) => {
    const around = 32, positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let i = 0; i <= around; i++) {
      const u = u0 + (u1 - u0) * i / around;
      for (let j = 0; j <= rings; j++) {
        on(u, phi0(u) + (phi1(u) - phi0(u)) * j / rings, out).toArray(positions, positions.length);
        uvs.push(i / around, j / rings); // unused (no texture), but merged meshes must share their attributes
      }
    }
    for (let i = 0; i < around; i++) for (let j = 0; j < rings; j++) {
      const a = i * (rings + 1) + j, b = a + rings + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const mesh = new Mesh(name, scene), data = new VertexData();
    data.positions = positions; data.uvs = uvs; data.indices = indices;
    data.normals = []; VertexData.ComputeNormals(positions, indices, data.normals);
    data.applyToMesh(mesh);
    if (closed) mesh.forceSharedVertices(); // the seam behind welded, so it shades smooth all round
    return mesh;
  };
  const shell = paint(patch("raccoon hood shell", -Math.PI, Math.PI, () => 0.001, rim, 0.004, 12, true), Color3.White()); // its colour from the look
  const band = paint(patch("raccoon hood mask", -1.25, 1.25, (u) => rim(u) - RACCOON_BAND * (0.6 + 0.4 * Math.cos(u)), (u) => rim(u) + 0.02, 0.0065, 4, false), RACCOON_MASK);
  // The ears: round and flat, standing up out of the shell a little forward of its top, tipped out to each side; a
  // pale inside facing ahead, a dark rim round it.
  const ears = [-1, 1].flatMap((side) => {
    const e = RACCOON_EARS, foot = on(Math.PI / 2 * side, Math.asin(Math.pow(e.x / R.x, 1 / RACCOON_BOX)));
    const at = new Vector3(side * e.x, foot.y + e.up, e.z), turn = Matrix.RotationYawPitchRoll(side * -0.25, -0.12, side * -0.3);
    const disc = (name: string, r: number, flat: number, ahead: number, colour: Color3) => {
      const m = CreateSphere(name, { diameter: 2, segments: 10 }, scene);
      m.bakeTransformIntoVertices(Matrix.Scaling(r, r * 1.05, flat).multiply(Matrix.Translation(0, 0, ahead)).multiply(turn).multiply(Matrix.Translation(at.x, at.y, at.z)));
      return paint(m, colour);
    };
    return [disc("raccoon hood ear", e.radius, e.flat, 0, RACCOON_EAR), disc("raccoon hood ear inside", e.radius * 0.68, e.flat * 0.7, e.flat * 0.55, RACCOON_EAR_IN)];
  });
  const shellVertices = shell.getTotalVertices();
  const raccoon = Mesh.MergeMeshes([shell, band, ...ears], true)!;
  raccoon.name = "raccoon hood";
  const cloth = new PBRMaterial("raccoon hood cloth", scene);
  cloth.albedoColor = Color3.White(); // times the vertex colours
  cloth.metallic = 0;
  cloth.roughness = 0.9;
  cloth.backFaceCulling = false; // the shell and band are one sheet thick
  cloth.twoSidedLighting = true;
  raccoon.material = cloth;
  raccoon.parent = head;
  raccoon.isPickable = false;
  raccoon.receiveShadows = true; // and so it throws them, as every part of the beaver does (src/light.ts)
  raccoon.onDisposeObservable.addOnce(() => cloth.dispose());
  // The shell's vertices come first in the merged mesh: those take the look's colour.
  const colours = Float32Array.from(raccoon.getVerticesData(VertexBuffer.ColorKind)!);
  raccoon.setVerticesData(VertexBuffer.ColorKind, colours, true); // updatable from here on
  const colourRaccoon = (c: RGB) => {
    for (let i = 0; i < shellVertices; i++) colours.set(c, i * 4);
    raccoon.updateVerticesData(VertexBuffer.ColorKind, colours);
  };
  raccoon.setEnabled(false); // every beaver starts in its hat
  return { raccoon, colourRaccoon };
}

// The Christmas outfit's hat, worn in the hat's place: a soft cone standing on the crown, a white fur brim round its
// foot, its tip bent back and down behind with a white pompom on the end, the hat's highest point. One mesh with its
// colours in the vertices, like the hat; the cone takes the look's hat colour, the brim and the pompom keep their white.
// In the head bone's space, fitted to the coat's skull (0.21 m across, the crown 0.183 m up between the ears): the
// brim sits round the crown where the felt hat's does, narrower than the skull and centred on it.
const CHRISTMAS_FUR = new Color3(0.86, 0.84, 0.8); // a warm white, kept under the bloom's threshold at night
const CHRISTMAS_FOOT = new Vector3(0, 0.188, 0.004); // the middle of the cone's foot, m
const CHRISTMAS_BEND = new Vector3(0, 0.305, -0.012), CHRISTMAS_TIP = new Vector3(0, 0.268, -0.09); // the cone's line: up, then over and down behind
const CHRISTMAS_RADIUS = { foot: 0.06, tip: 0.009 }; // m, the cone's thickness from its foot to its tip
const CHRISTMAS_BRIM = { diameter: 0.128, thickness: 0.034 }; // m, the fur ring round the foot
const CHRISTMAS_POMPOM = 0.03; // m, its radius

function makeChristmasHat(scene: Scene, head: TransformNode) {
  // The cone's line, a quadratic curve from the foot through the bend to the tip; it tapers along it, softly rounded.
  const steps = 24, line = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
    return CHRISTMAS_FOOT.scale(a).add(CHRISTMAS_BEND.scale(b)).add(CHRISTMAS_TIP.scale(c));
  });
  const radius = (i: number) => {
    const t = i / steps;
    return CHRISTMAS_RADIUS.tip + (CHRISTMAS_RADIUS.foot - CHRISTMAS_RADIUS.tip) * Math.pow(1 - t, 1.25);
  };
  const cone = paint(CreateTube("christmas hat cone", { path: line, radiusFunction: radius, tessellation: 16, cap: Mesh.CAP_ALL }, scene), Color3.White()); // its colour from the look
  const brim = CreateTorus("christmas hat brim", { diameter: CHRISTMAS_BRIM.diameter, thickness: CHRISTMAS_BRIM.thickness, tessellation: 24 }, scene);
  brim.bakeTransformIntoVertices(Matrix.Scaling(1, 0.85, 1).multiply(Matrix.Translation(CHRISTMAS_FOOT.x, CHRISTMAS_FOOT.y + 0.006, CHRISTMAS_FOOT.z)));
  paint(brim, CHRISTMAS_FUR);
  const pompom = CreateSphere("christmas hat pompom", { diameter: 2 * CHRISTMAS_POMPOM, segments: 10 }, scene);
  pompom.bakeTransformIntoVertices(Matrix.Translation(CHRISTMAS_TIP.x, CHRISTMAS_TIP.y, CHRISTMAS_TIP.z));
  paint(pompom, CHRISTMAS_FUR);
  const coneVertices = cone.getTotalVertices();
  const christmas = Mesh.MergeMeshes([cone, brim, pompom], true)!;
  christmas.name = "christmas hat";
  const cloth = new PBRMaterial("christmas hat cloth", scene);
  cloth.albedoColor = Color3.White(); // times the vertex colours
  cloth.metallic = 0;
  cloth.roughness = 0.92;
  christmas.material = cloth;
  christmas.parent = head;
  christmas.isPickable = false;
  christmas.receiveShadows = true; // and so it throws them, as every part of the beaver does (src/light.ts)
  christmas.onDisposeObservable.addOnce(() => cloth.dispose());
  // The cone's vertices come first in the merged mesh: those take the look's colour.
  const colours = Float32Array.from(christmas.getVerticesData(VertexBuffer.ColorKind)!);
  christmas.setVerticesData(VertexBuffer.ColorKind, colours, true); // updatable from here on
  const colourCone = (c: RGB) => {
    for (let i = 0; i < coneVertices; i++) colours.set(c, i * 4);
    christmas.updateVerticesData(VertexBuffer.ColorKind, colours);
  };
  christmas.setEnabled(false); // every beaver starts in its hat
  return { christmas, colourCone };
}

export const loadBeaver: LoadBeaver = async (scene) => {
  const [asset, print] = await Promise.all([ImportMeshAsync(beaverGlb, scene, { pluginExtension: ".glb" }), shirtTexture(scene)]);
  for (const group of asset.animationGroups) { group.stop(); group.dispose(); }
  const root = asset.meshes[0]!;
  const nodes = new Map<string, TransformNode>([...asset.transformNodes, ...asset.meshes].map(node => [node.name, node]));
  const shirt = nodes.get("shirt")!;
  const body = nodes.get("body");
  if (!(body instanceof Mesh) || !(body.material instanceof PBRMaterial)) throw new Error("Missing beaver coat mesh");
  const material = body.material;
  const fur = createCoat(body, material);
  const calm = new Color3(...CHESTNUT), red = new Color3(0.48, 0.035, 0.018);
  const shirtMat = asset.meshes.find(m => m.name === "shirt")!.material as PBRMaterial;
  shirtMat.albedoTexture = print;
  // Each part takes shadows and so throws them (src/light.ts), but the small dark ones: an eye, a claw or a whisker
  // shows neither, and each would be one more draw in the shadow map for every beaver.
  for (const part of asset.meshes) part.receiveShadows = !/^(eye|glint|nose|nostril|whisker|brow|claw)$/.test(part.material?.name ?? "");
  const { hat, colourFelt } = makeHat(scene, nodes.get("head")!);
  const { hood, colourShell } = makeHood(scene, nodes.get("head")!);
  const { fish, colourBody } = makeFishHat(scene, nodes.get("head")!);
  const { raccoon, colourRaccoon } = makeRaccoonHood(scene, nodes.get("head")!);
  const { christmas, colourCone } = makeChristmasHat(scene, nodes.get("head")!);
  const printed = shirtMat.albedoColor.clone();
  const copy = (l: Look): Look => ({ shirt: [...l.shirt], hat: [...l.hat], headwear: l.headwear ?? "felt" });
  let look = copy(DEFAULT_LOOK), headwear = true;
  // The headwear switch (beaver.hat) and the look together: exactly one of the felt hat, the hood, the fish hat, the
  // raccoon hood and the Christmas hat; none with it off.
  const wearHeadwear = () => {
    hat.setEnabled(headwear && look.headwear === "felt");
    hood.setEnabled(headwear && look.headwear === "hood");
    fish.setEnabled(headwear && look.headwear === "fish");
    raccoon.setEnabled(headwear && look.headwear === "raccoon");
    christmas.setEnabled(headwear && look.headwear === "christmas");
  };
  // Where the beaver sees from: the file's mark between its eyes, turned as the head bone is.
  const eyes = nodes.get("eyes")!;
  eyes.rotationQuaternion = Quaternion.Identity();
  // The small parts (face, hands, feet, claws) are skinned, one mesh per material: seen wherever the body is.
  for (const part of asset.meshes) if (part.name.startsWith("details")) part.setBoundingInfo(body.getBoundingInfo());
  const bones = BONES.map(name => {
    const node = nodes.get(name);
    if (!node) throw new Error(`Missing beaver bone: ${name}`);
    node.rotationQuaternion ??= Quaternion.Identity();
    return { name, node, rotation: node.rotationQuaternion.clone(), position: node.position.clone(), scale: node.scaling.clone() };
  });
  const morphs = asset.meshes.flatMap(mesh => mesh.morphTargetManager?.numTargets ? [mesh.morphTargetManager.getTarget(0)] : []);
  const eye = asset.meshes.map(mesh => mesh.material).find(m => m?.name === "eye") as PBRMaterial | undefined;
  const skin = asset.meshes.map(mesh => mesh.material).find(m => m?.name === "skin") as PBRMaterial | undefined;
  const skinAtRest = skin?.albedoColor.clone(), redSkin = new Color3(0.16, 0.01, 0.008);
  const managers = new Set(asset.meshes.map(mesh => mesh.morphTargetManager));
  root.onDisposeObservable.addOnce(() => {
    for (const manager of managers) manager?.dispose();
    for (const skeleton of asset.skeletons) skeleton.dispose();
  });
  material.albedoColor.copyFrom(calm);
  let anger = 0;
  const DRY = 12; // s from dripping to dry once out of the water
  for (const morph of morphs) morph.influence = 0; // the file stores the furious body at 1: a calm beaver starts calm
  return {
    root, eyes, hand: nodes.get("hand_R")!, leftHand: nodes.get("hand_L")!, chest: nodes.get("chest")!,
    get anger() { return anger; },
    set anger(value) {
      if (anger === value) return;
      anger = Math.min(1, Math.max(0, value));
      Color3.LerpToRef(calm, red, anger, material.albedoColor);
      if (skin && skinAtRest) Color3.LerpToRef(skinAtRest, redSkin, anger, skin.albedoColor);
      fur.coat.anger = anger;
      for (const morph of morphs) morph.influence = anger;
      eye?.emissiveColor.set(Math.max(0, anger - 0.5) * 2, 0, 0);
    },
    get shirt() { return shirt.isEnabled(false); },
    set shirt(on) { shirt.setEnabled(on); fur.coat.dressed = on; },
    get hat() { return headwear; },
    set hat(on) { headwear = on; wearHeadwear(); },
    get look() { return copy(look); },
    set look(next) {
      look = copy(next);
      shirtMat.albedoColor.set(printed.r * look.shirt[0], printed.g * look.shirt[1], printed.b * look.shirt[2]);
      ({ felt: colourFelt, hood: colourShell, fish: colourBody, raccoon: colourRaccoon, christmas: colourCone })[look.headwear!](look.hat);
      wearHeadwear();
    },
    get coat(): RGB { return [calm.r, calm.g, calm.b]; },
    set coat(c) {
      calm.set(...c);
      Color3.LerpToRef(calm, red, anger, material.albedoColor);
    },
    get hair(): Hair { return { length: fur.coat.length, thickness: fur.coat.thickness, guard: fur.coat.guard }; },
    set hair(h) {
      fur.coat.length = h.length;
      fur.coat.thickness = h.thickness;
      fur.coat.guard = h.guard;
    },
    get grey() { return fur.coat.grey; },
    set grey(value) { fur.coat.grey = Math.min(1, Math.max(0, value)); },
    pose(pose) {
      for (const { name, node, rotation, position, scale } of bones) {
        const p = pose[name];
        if (p) Quaternion.FromArrayToRef(p.rotation, 0, node.rotationQuaternion!);
        else node.rotationQuaternion!.copyFrom(rotation);
        if (p?.translation) Vector3.FromArrayToRef(p.translation, 0, node.position);
        else node.position.copyFrom(position);
        if (p?.scale !== undefined) node.scaling.setAll(p.scale);
        else node.scaling.copyFrom(scale);
      }
    },
    update(dt) {
      fur.update();
      // Wet as deep as the feet are in the pond (src/world/water.ts keeps its live level in scene.metadata): this
      // beaver and every other player's alike, without being told that they swim.
      const level = (scene.metadata?.water as { level: number } | undefined)?.level;
      const soaked = level === undefined ? 0 : Math.min(1, Math.max(0, (level - root.getAbsolutePosition().y) / 0.25));
      fur.coat.wet = Math.max(soaked, fur.coat.wet - dt / DRY);
    },
  };
};
