// Local verification only. Never loads or contacts production services.
const { spawn } = require("node:child_process")
const path = require("node:path")
const root = path.resolve(__dirname, "..")
const actions = {
  generate: [require.resolve("@medusajs/cli/cli.js"), "db:generate", "checkout"],
  migrate: [require.resolve("@medusajs/cli/cli.js"), "db:migrate"],
  build: [require.resolve("@medusajs/cli/cli.js"), "build"],
  test: ["--dns-result-order=ipv4first", "--experimental-vm-modules", require.resolve("jest/bin/jest"), "--runInBand", "--forceExit", "--testPathPatterns=pay-later"],
}
const args = actions[process.argv[2]]
if (!args) throw Error("Choose generate, migrate, build or test")
const env = { ...process.env,
  NODE_ENV: "test", TEST_TYPE: "integration:http",
  DB_HOST: "localhost", DB_PORT: "15433", DB_USERNAME: "checkout_test", DB_PASSWORD: "checkout_test_only",
  DATABASE_URL: "postgres://checkout_test:checkout_test_only@localhost:15433/checkout_seed",
  DISABLE_REDIS: "true", CHECKOUT_PAYMENT_MODE: "pay_later",
  JWT_SECRET: "local-checkout-verification-only", COOKIE_SECRET: "local-checkout-verification-only",
  STORE_CORS: "http://localhost:8000", ADMIN_CORS: "http://localhost:9000", AUTH_CORS: "http://localhost:8000,http://localhost:9000",
  S3_ACCESS_KEY_ID: "test-only", S3_SECRET_ACCESS_KEY: "test-only", S3_BUCKET: "checkout-test", S3_REGION: "us-east-1",
  S3_ENDPOINT: "http://127.0.0.1:15999", S3_FILE_URL: "http://127.0.0.1:15999/test",
  MEDUSA_BACKEND_URL: "http://localhost:9000", MEDUSA_DISABLE_TELEMETRY: "true",
}
for (const name of Object.keys(env)) if (/^(SMTP_|SENDGRID_|REDIS_URL$|CACHE_REDIS_URL$|SENTRY_|N8N_)/.test(name)) delete env[name]
const child = spawn(process.execPath, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true })
const fs = require("node:fs")
const report = process.env.CHECKOUT_VERIFY_LOG
const stream = report ? fs.createWriteStream(report) : null
let tail = ""
for (const pipe of [child.stdout, child.stderr]) pipe.on("data", chunk => {
  if (stream) stream.write(chunk)
  tail = (tail + chunk).slice(-16000)
  if (!stream) process.stdout.write(chunk)
})
child.on("error", error => { console.error(error.message); process.exitCode = 1 })
child.on("exit", code => {
  if (stream) { stream.end(); console.log(tail.slice(-7000)); console.log("Full local verification log:", report) }
  process.exitCode = code || 0
})
