import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  ssr: {
    external: ['mssql', 'mssql/msnodesqlv8'],
  },
  build: {
    ssr: 'server/index.js',
    outDir: 'dist-server',
    target: 'node24',
    rollupOptions: {
      external: ['mssql', 'mssql/msnodesqlv8'],
    },
  },
});
