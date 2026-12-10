const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const { shouldServeStreamingMetadata } = require("next/dist/server/lib/streaming-metadata")

test("browser and crawler requests both resolve metadata before streaming the route", () => {
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../next.config.js"), "utf8"), {
    module, process: { env: {} }, require: name => {
      assert.equal(name, "./check-env-variables")
      return () => {}
    },
  })
  const rule = module.exports.htmlLimitedBots.source
  for (const agent of [undefined, "", "Mozilla/5.0 Chrome/130.0 Safari/537.36", "Mozilla/5.0 iPhone Mobile Safari/604.1", "Googlebot", "bingbot", "Twitterbot"]) {
    assert.equal(shouldServeStreamingMetadata(agent, rule), false, agent)
  }
})
