/**
 * One-off: upload public/images/** to ImageKit under the same paths
 * (public/images/run.jpg -> /images/run.jpg), so the paths already in the
 * seed data and the database work unchanged as ImageKit file paths.
 * Files that already exist are skipped, so it is safe to run again.
 *
 *   pnpm imagekit:upload-images
 */
import { config } from "dotenv";
import { openAsBlob } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";

config({ path: ".env.local", quiet: true });

const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
if (!privateKey) throw new Error("Set IMAGEKIT_PRIVATE_KEY in .env.local");
const auth = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
const PUBLIC_DIR = path.resolve("public");

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])));
  return nested.flat();
}

/** File paths already in an ImageKit folder, e.g. "/images/run.jpg". */
async function existing(folder: string): Promise<Set<string>> {
  const res = await fetch(`https://api.imagekit.io/v1/files?path=${encodeURIComponent(folder)}&type=file&limit=1000`, {
    headers: { Authorization: auth },
  });
  if (!res.ok) throw new Error(`Listing ${folder} failed: ${res.status} ${await res.text()}`);
  const files = (await res.json()) as { filePath: string }[];
  return new Set(files.map((f) => f.filePath));
}

async function main() {
  const files = await walk(path.join(PUBLIC_DIR, "images"));
  const byFolder = new Map<string, string[]>();
  for (const file of files) {
    const folder = `/${path.relative(PUBLIC_DIR, path.dirname(file)).split(path.sep).join("/")}`;
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), file]);
  }

  let uploaded = 0;
  let skipped = 0;
  for (const [folder, list] of byFolder) {
    const have = await existing(folder);
    for (const file of list) {
      const name = path.basename(file);
      if (have.has(`${folder}/${name}`)) {
        skipped++;
        continue;
      }
      const form = new FormData();
      form.append("file", await openAsBlob(file), name);
      form.append("fileName", name);
      form.append("folder", folder);
      form.append("useUniqueFileName", "false");
      form.append("overwriteFile", "false");
      const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", { method: "POST", headers: { Authorization: auth }, body: form });
      // The file listing can lag behind recent uploads; the upload API still refuses to overwrite.
      if (res.status === 400 && (await res.clone().text()).includes("already exists")) {
        skipped++;
        continue;
      }
      if (!res.ok) throw new Error(`Uploading ${folder}/${name} failed: ${res.status} ${await res.text()}`);
      const { filePath } = (await res.json()) as { filePath: string };
      console.log(`uploaded ${filePath}`);
      uploaded++;
    }
  }
  console.log(`Done: ${uploaded} uploaded, ${skipped} already there.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
