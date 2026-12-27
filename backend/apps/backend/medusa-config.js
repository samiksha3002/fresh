const path = require("path")
const fs = require("fs")

const {
  defineConfig,
  loadEnv,
} = require("@medusajs/framework/utils")

// ---------------------------------------------------------
// Load environment variables
// ---------------------------------------------------------

loadEnv(
  process.env.NODE_ENV || "development",
  process.cwd()
)

// ---------------------------------------------------------
// Redis
// ---------------------------------------------------------

const REDIS_URL = process.env.REDIS_URL

const useRedis =
  !!REDIS_URL &&
  process.env.DISABLE_REDIS !== "true"

// Do NOT print REDIS_URL.
// It contains a private connection string.
console.log("useRedis =", useRedis)

// ---------------------------------------------------------
// Testimonials module path
//
// BUILD TIME
// cwd:
//   backend/apps/backend
//
// Compiled module:
//   backend/apps/backend/.medusa/server/src/modules/testimonials
//
// RUNTIME
// cwd:
//   backend/apps/backend/.medusa/server
//
// Compiled module:
//   backend/apps/backend/.medusa/server/src/modules/testimonials
// ---------------------------------------------------------

const compiledModuleFromProjectRoot = path.resolve(
  process.cwd(),
  ".medusa/server/src/modules/testimonials"
)

const moduleFromCurrentDirectory = path.resolve(
  process.cwd(),
  "src/modules/testimonials"
)

const testimonialsModulePath = fs.existsSync(
  compiledModuleFromProjectRoot
)
  ? compiledModuleFromProjectRoot
  : moduleFromCurrentDirectory

console.log(
  "Testimonials module path:",
  testimonialsModulePath
)

// ---------------------------------------------------------
// Redis modules
// ---------------------------------------------------------

const redisModules = useRedis
  ? [
      {
        resolve:
          "@medusajs/medusa/event-bus-redis",

        options: {
          redisUrl: REDIS_URL,
        },
      },

      {
        resolve:
          "@medusajs/medusa/workflow-engine-redis",

        options: {
          redis: {
            redisUrl: REDIS_URL,
          },
        },
      },

      {
        resolve:
          "@medusajs/medusa/locking",

        options: {
          providers: [
            {
              resolve:
                "@medusajs/medusa/locking-redis",

              id: "locking-redis",

              is_default: true,

              options: {
                redisUrl: REDIS_URL,
              },
            },
          ],
        },
      },
    ]
  : []

// ---------------------------------------------------------
// Email delivery
//
// Sends through the existing mailbox on koveatouch.com, and is
// registered only when its credentials are set. The local
// provider keeps the default admin "feed" channel working.
// The path is resolved like the testimonials module above.
// ---------------------------------------------------------

const compiledSmtpModule = path.resolve(
  process.cwd(),
  ".medusa/server/src/modules/smtp-notification"
)

const smtpModulePath = fs.existsSync(compiledSmtpModule)
  ? compiledSmtpModule
  : path.resolve(process.cwd(), "src/modules/smtp-notification")

const emailModules =
  process.env.SMTP_USER && process.env.SMTP_PASSWORD
    ? [
        {
          resolve: "@medusajs/medusa/notification",
          options: {
            providers: [
              {
                resolve: "@medusajs/medusa/notification-local",
                id: "local",
                options: {
                  name: "Local Notification Provider",
                  channels: ["feed"],
                },
              },
              {
                resolve: smtpModulePath,
                id: "smtp",
                options: {
                  channels: ["email"],
                  host: process.env.SMTP_HOST || "smtp.hostinger.com",
                  port: Number(process.env.SMTP_PORT || 465),
                  user: process.env.SMTP_USER,
                  password: process.env.SMTP_PASSWORD,
                  from: `Kovea Touch <${process.env.SMTP_USER}>`,
                },
              },
            ],
          },
        },
      ]
    : []

// ---------------------------------------------------------
// Medusa configuration
// ---------------------------------------------------------

module.exports = defineConfig({
  // -------------------------------------------------------
  // Admin
  // -------------------------------------------------------

  admin: {
    disable: false,

    backendUrl:
      process.env.MEDUSA_BACKEND_URL,
  },

  // -------------------------------------------------------
  // Project configuration
  // -------------------------------------------------------

  projectConfig: {
    ...(useRedis
      ? {
          redisUrl: REDIS_URL,
        }
      : {}),

    http: {
      storeCors:
        process.env.STORE_CORS ||
        "http://localhost:8000,http://localhost:7001",

      adminCors:
        process.env.ADMIN_CORS,

      authCors:
        process.env.AUTH_CORS,

      jwtSecret:
        process.env.JWT_SECRET,

      cookieSecret:
        process.env.COOKIE_SECRET,
    },
  },

  // -------------------------------------------------------
  // Modules
  // -------------------------------------------------------

  modules: [
    // -----------------------------------------------------
    // Redis / Event Bus / Workflow / Locking
    // -----------------------------------------------------

    ...redisModules,
    ...emailModules,
    {
      resolve: path.resolve(process.cwd(), "src/modules/checkout"),
    },
    {
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [{
          resolve: path.resolve(process.cwd(), "src/modules/pay-later"),
          id: "manual",
          options: {},
        }],
      },
    },

    // -----------------------------------------------------
    // S3 File Storage
    // -----------------------------------------------------

    {
      resolve:
        "@medusajs/medusa/file",

      options: {
        providers: [
          {
            resolve:
              "@medusajs/medusa/file-s3",

            id: "s3",

            options: {
              file_url:
                process.env.S3_FILE_URL,

              access_key_id:
                process.env.S3_ACCESS_KEY_ID,

              secret_access_key:
                process.env.S3_SECRET_ACCESS_KEY,

              region:
                process.env.S3_REGION,

              bucket:
                process.env.S3_BUCKET,

              endpoint:
                process.env.S3_ENDPOINT,

              additional_client_config: {
                forcePathStyle: true,
              },
            },
          },
        ],
      },
    },

    // -----------------------------------------------------
    // Custom Testimonials Module
    // -----------------------------------------------------

    {
      resolve: testimonialsModulePath,
    },
    {
      resolve: fs.existsSync(path.resolve(process.cwd(), ".medusa/server/src/modules/blog"))
        ? path.resolve(process.cwd(), ".medusa/server/src/modules/blog")
        : path.resolve(process.cwd(), "src/modules/blog"),
    },
  ],
})
