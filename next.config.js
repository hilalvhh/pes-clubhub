/** @type {import('next').NextConfig} */
const nextConfig = {
    // Enable React strict mode for better error detection
    reactStrictMode: true,

    // Disable x-powered-by header for security
    poweredByHeader: false,

    // Configure API routes
    async headers() {
        return [
            {
                source: '/api/:path*',
                headers: [
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff',
                    },
                    {
                        key: 'X-Frame-Options',
                        value: 'DENY',
                    },
                    {
                        key: 'X-XSS-Protection',
                        value: '1; mode=block',
                    },
                ],
            },
        ];
    },

    // Webpack configuration to handle native modules
    webpack: (config, { isServer }) => {
        if (isServer) {
            // Exclude .node files from webpack processing on server
            config.externals = config.externals || [];
            config.externals.push({
                '@node-rs/argon2': 'commonjs @node-rs/argon2',
            });
        }
        return config;
    },
};

module.exports = nextConfig;
