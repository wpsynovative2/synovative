import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Supabase Storage — blog cover images in the public `blog` bucket.
      // `next/image` resizes them, since the free plan has no transforms.
      new URL("https://*.supabase.co/storage/v1/object/public/**"),
      // Google Business Profile reviewer avatars used by the testimonials block.
      new URL("https://lh3.googleusercontent.com/**"),
      // YouTube thumbnails for the property shooting sample videos.
      new URL("https://i.ytimg.com/**"),
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
