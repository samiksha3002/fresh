const checkEnvVariables = require("./check-env-variables")

checkEnvVariables()

/**
 * Medusa Cloud-related environment variables
 */
const S3_HOSTNAME = process.env.MEDUSA_CLOUD_S3_HOSTNAME
const S3_PATHNAME = process.env.MEDUSA_CLOUD_S3_PATHNAME

/**
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  reactStrictMode: true,

  // A shared page older than one day is rebuilt before it is shown again.
  expireTime: 86400,

  // Next 15 streamed metadata can retain the previous route's hoisted links
  // during client navigation. Resolve a single head before streaming the UI.
  htmlLimitedBots: /.*/,

  logging: {
    fetches: {
      fullUrl: true,
    },
  },

  eslint: {
    ignoreDuringBuilds: true,
  },

  typescript: {
    ignoreBuildErrors: false,
  },

  experimental: {
    // These packages export everything from one file. Import only what is used.
    optimizePackageImports: ["@medusajs/ui", "@medusajs/icons", "radix-ui"],
  },

  async headers() {
    const cacheFor = (value) => [{ key: "Cache-Control", value }]
    return [
      {
        source: "/:path((?!_next/).*\\.(?:avif|gif|ico|jpe?g|png|svg|webp))",
        headers: cacheFor("public, max-age=86400, stale-while-revalidate=604800"),
      },
      {
        // These names contain a content hash, so a changed image gets a new URL.
        source: "/images/opt/:path*",
        headers: cacheFor("public, max-age=31536000, immutable"),
      },
    ]
  },

  images: {
    // Cloudinary resizes product photos; site images use pre-built copies.
    // Neither goes through (or is billed by) Vercel image optimization.
    loader: "custom",
    loaderFile: "./src/lib/util/image-loader.ts",
    deviceSizes: [480, 640, 828, 1080, 1280, 1600, 2048],
    imageSizes: [160, 256, 384],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },

      {
        protocol: "https",
        hostname: "medusa-public-images.s3.eu-west-1.amazonaws.com",
      },

      {
        protocol: "https",
        hostname: "medusa-server-testing.s3.amazonaws.com",
      },

      {
        protocol: "https",
        hostname: "medusa-server-testing.s3.us-east-1.amazonaws.com",
      },

      // Unsplash
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },

      // Kovea Touch - Supabase Product Images
      {
        protocol: "https",
        hostname: "iywsowwyrjpnneqmbcek.supabase.co",
      },

      ...(S3_HOSTNAME && S3_PATHNAME
        ? [
            {
              protocol: "https",
              hostname: S3_HOSTNAME,
              pathname: S3_PATHNAME,
            },
          ]
        : []),
    ],
  },
}

module.exports = nextConfig
