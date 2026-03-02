/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://llm-router:8000/:path*",
      },
    ];
  },
};

export default nextConfig;
