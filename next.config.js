/** @type {import('next').NextConfig} */
const nextConfig = {
  // output: 'export', // 移除以支持 API 路由和服务端功能
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
  turbopack: {},
};

module.exports = nextConfig;
