// Creates responsive AVIF/WebP copies of the large images in public/.
// Run after adding or replacing one of the files listed below:
//   node scripts/optimize-images.mjs
// File names contain a content hash, so they can be cached for a year safely.
import { createHash } from "node:crypto"
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
// sharp ships with Next.js; resolve it from there instead of adding a package.
const sharp = createRequire(require.resolve("next/package.json"))("sharp")
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const output = path.join(root, "public/images/opt")

const large = [480, 768, 1080, 1600, 2069]
const small = [256, 384, 640]
const sources = {
  "full face.png": large, "hero Final 2.jpg": large, "Hero Final 1.png": large,
  "Hero Final 4.jpg": large, "Hero final 3.png": large, "about main.jpeg": [480, 736],
  "acne.jpg": small, "aging.jpg": small, "oily sceen.jpg": small, "pigmentation.jpg": small,
  "largepore.jpeg": small, "hairloss.jpg": small, "freezy.png": small, "dandruff.webp": small,
  "brownlogo.png": [256, 384, 640],
}

await mkdir(output, { recursive: true })
const manifest = {}, expected = new Set()
for (const [file, requested] of Object.entries(sources)) {
  const input = await readFile(path.join(root, "public", file))
  const { width, height } = await sharp(input).metadata()
  const hash = createHash("sha256").update(input).digest("hex").slice(0, 8)
  const base = `${path.parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${hash}`
  const widths = [...new Set(requested.map(value => Math.min(value, width)))]
  for (const size of widths) {
    for (const format of ["avif", "webp"]) {
      const name = `${base}-${size}.${format}`
      expected.add(name)
      if (await stat(path.join(output, name)).catch(() => null)) continue
      const image = sharp(input).resize({ width: size, withoutEnlargement: true })
      await (format === "avif" ? image.avif({ quality: 58, effort: 6 }) : image.webp({ quality: 80, effort: 6 }))
        .toFile(path.join(output, name))
    }
  }
  manifest[`/${file}`] = { base, width, height, widths }
}
for (const name of await readdir(output)) if (!expected.has(name)) await rm(path.join(output, name))
await writeFile(path.join(root, "src/lib/util/local-images.json"), JSON.stringify(manifest, null, 2) + "\n")
console.log(`${expected.size} images ready in public/images/opt`)
