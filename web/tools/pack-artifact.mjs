// Copies web/dist to web/dist-artifact for hosts that serve no .bin files: each .bin becomes
// base64 text (.b64.txt) and meta.json points to the text files. src/data.ts decodes them.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = new URL("../dist/", import.meta.url).pathname;
const dst = new URL("../dist-artifact/", import.meta.url).pathname;
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true });
const data = join(dst, "data");
const meta = JSON.parse(readFileSync(join(data, "meta.json"), "utf8"));
for (const name of ["voxels", "terrain"]) {
  writeFileSync(join(data, `${name}.b64.txt`), readFileSync(join(data, `${name}.bin`)).toString("base64"));
  rmSync(join(data, `${name}.bin`));
}
meta.voxels_file = "voxels.b64.txt";
meta.terrain.file = "terrain.b64.txt";
writeFileSync(join(data, "meta.json"), JSON.stringify(meta));
console.log("wrote", dst);
