/** @type {import('next').NextConfig} */
const config = {
  // GitHub Pages remains available with an explicitly hosted API.
  ...(process.env.NEXT_PUBLIC_BASE_PATH ? {
    output: "export",
    basePath: process.env.NEXT_PUBLIC_BASE_PATH,
    trailingSlash: true,
  } : {
    async rewrites() {
      return [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/:path*" }];
    },
  }),
};
export default config;
