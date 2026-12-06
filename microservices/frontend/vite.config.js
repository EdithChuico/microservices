import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'GATEWAY_');
  const protection = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
  const csp = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
  return {
    plugins: [react()],
    server: {
      strictPort: true,
      headers: {
        ...protection,
        'Content-Security-Policy': `${csp}; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:5173 ws://127.0.0.1:5173`,
      },
      proxy: {
        '/api/': {
          target: env.GATEWAY_URL || 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
      },
    },
    preview: {
      headers: { ...protection, 'Content-Security-Policy': csp },
    },
  };
});
