// Moves the art from ./assets into ./public and reports anything missing.
// Run with: npm run assets
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const src = path.join(root, "assets");
const dest = path.join(root, "public");

const SHAPES = ["bauble", "star", "heart", "finial", "teardrop"];
const COLOURS = ["red", "orange", "yellow", "pink", "blue", "lavender", "green"];
const expected = [
  "room.png",
  "tree.png",
  "bell.png",
  ...SHAPES.flatMap((s) => COLOURS.map((c) => `ornaments/${s}-${c}.png`)),
];

if (!fs.existsSync(src)) {
  console.error("No ./assets folder found. Put the art in ./assets and run again.");
  process.exit(1);
}

const listAll = (dir, base = "") =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listAll(path.join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`],
  );

const found = new Set(listAll(src));
const missing = expected.filter((f) => !found.has(f));
const unexpected = [...found].filter((f) => !expected.includes(f) && !f.startsWith("."));

if (missing.length || unexpected.length) {
  if (missing.length) console.error(`Missing (${missing.length}):\n  ${missing.join("\n  ")}`);
  if (unexpected.length)
    console.error(`Not expected / named differently (${unexpected.length}):\n  ${unexpected.join("\n  ")}`);
  console.error("\nNothing was moved. Fix the names above and run again.");
  process.exit(1);
}

fs.mkdirSync(path.join(dest, "ornaments"), { recursive: true });
for (const f of expected) fs.renameSync(path.join(src, f), path.join(dest, f));
console.log(`Moved ${expected.length} files into ./public.`);
