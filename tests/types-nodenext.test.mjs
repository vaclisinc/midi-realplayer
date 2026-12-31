import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const tsc = resolve("node_modules/typescript/bin/tsc");

test("published declarations resolve under node16, nodenext and bundler", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "midi-realplayer-types-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const pkg = join(dir, "node_modules/midi-realplayer");
  await mkdir(pkg, { recursive: true });
  await cp("package.json", join(pkg, "package.json"));
  execFileSync(process.execPath, [tsc, "-p", "tsconfig.types.json", "--outDir", join(pkg, "dist/types")]);
  await writeFile(join(dir, "package.json"), '{"type":"module"}');
  // The unused @ts-expect-error fails the check if the element type degrades to any.
  await writeFile(join(dir, "consumer.ts"), `
import { mount, setDefaultAssetBase } from "midi-realplayer";
// @ts-expect-error The element must not be typed as any.
const wrong: symbol = document.querySelector("midi-realplayer");
export { mount, setDefaultAssetBase, wrong };
`);
  for (const [module, resolution] of [["node16", "node16"], ["nodenext", "nodenext"], ["esnext", "bundler"]]) {
    const result = spawnSync(process.execPath, [
      tsc, "--noEmit", "--strict", "--target", "es2022",
      "--module", module, "--moduleResolution", resolution, "consumer.ts"
    ], { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, `${resolution}:\n${result.stdout}${result.stderr}`);
  }
});
