/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },

  async redirects() {
    return [
      {
        source: "/:slug([^/]+)/:chapter([^/]+)",
        destination: "/komik/:slug/:chapter",
        permanent: true,
      },
    ]
  },

  images: {
    remotePatterns: [
      { protocol: "https", hostname: "komik7.my.id" },
      { protocol: "https", hostname: "*.komik7.my.id" },
      { protocol: "https", hostname: "i0.wp.com" },
      { protocol: "https", hostname: "i1.wp.com" },
      { protocol: "https", hostname: "i2.wp.com" },
      { protocol: "https", hostname: "i3.wp.com" },
      { protocol: "https", hostname: "komiku.org" },
      { protocol: "https", hostname: "*.komiku.org" },
    ],
    formats: ["image/webp", "image/avif"],
    minimumCacheTTL: 86400,
    deviceSizes: [320, 480, 640, 768],
    imageSizes: [96, 128, 192, 256],
  },

  async headers() {
    return [
      {
        source: "/api/genres",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=21600, stale-while-revalidate=3600" }],
      },
      {
        source: "/api/scrape-detail",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=3600, stale-while-revalidate=600" }],
      },
      {
        source: "/api/scrape-list",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=1800, stale-while-revalidate=300" }],
      },
      {
        source: "/api/category-slug",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=7200, stale-while-revalidate=600" }],
      },
    ]
  },
}

export default nextConfig
