// Inspect what packStage actually packs — look for @prisma/client entries.
import { packStage } from "/home/z/my-project/skills/site-deploy/scripts/stage.mjs";
import zlib from "node:zlib";

const stage = "/home/z/my-project/.zcode-site/stage";
const packed = await packStage(stage, { cwd: "/" });

if (packed.problems) {
  console.log("PACK PROBLEMS:", packed.problems);
  process.exit(0);
}
console.log("packed:", packed.result);

// gunzip then parse tar headers
const tar = zlib.gunzipSync(packed.body);
const names = [];
let off = 0;
while (off + 512 <= tar.length) {
  const header = tar.subarray(off, off + 512);
  if (header.every((b) => b === 0)) break;
  const nameEnd = header.indexOf(0, 0, 100);
  let name = header.subarray(0, nameEnd === -1 ? 100 : nameEnd).toString("utf8");
  const type = header.toString("ascii", 156, 157);
  const sizeField = header.toString("ascii", 124, 136).replace(/\0| /g, "");
  const size = parseInt(sizeField, 8) || 0;
  if (type === "x" || type === "g") {
    // PAX header: record in body
    if (type === "x") {
      const body = tar.subarray(off + 512, off + 512 + size).toString("utf8");
      const m = body.match(/ path=(.*?)\n/);
      if (m) name = m[1];
    }
  }
  off += 512 + size + ((512 - (size % 512)) % 512);
  if (type === "0" || type === "x") names.push(name);
}

console.log("tar entries:", names.length);
const hits = names.filter((n) => n.includes("@prisma"));
console.log("@prisma entries in tar:", hits.length);
for (const h of hits.slice(0, 15)) console.log("  ", h);
const direct = names.filter((n) => n.startsWith("node_modules/@prisma/client"));
console.log("node_modules/@prisma/client entries:", direct.length);
if (direct.length === 0) {
  console.log("MISSING from tar — packing bug confirmed");
  const prismaRoot = names.filter((n) => n.startsWith("node_modules/.prisma"));
  console.log("node_modules/.prisma entries:", prismaRoot.length);
}
