// Regenerate committed hero derivatives using Next's already installed Sharp.
const fs = require("node:fs")
const path = require("node:path")
const { createRequire } = require("node:module")
const sharp = createRequire(require.resolve("next/package.json"))("sharp")
const root = path.join(__dirname, "../public")
const output = path.join(root, "images/hero/responsive")
const assets = { "hero Final 2.jpg": "before-1", "Hero Final 1.png": "after-1", "Hero Final 4.jpg": "before-2", "Hero final 3.png": "after-2" }
async function main() {
  fs.mkdirSync(output, { recursive: true })
  for (const [source, name] of Object.entries(assets)) {
    const input = path.join(root, source)
    const { width } = await sharp(input).metadata()
    const widths = [...[480, 768, 1080, 1600, 2400].filter(value => value < width), width]
    for (const size of widths) await sharp(input).rotate().resize({ width: size, withoutEnlargement: true }).webp({ quality: 85 }).toFile(path.join(output, `${name}-${size}.webp`))
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
