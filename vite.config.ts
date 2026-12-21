import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 纯前端原型：无后端代理、无数据库、无外部 AI 服务调用。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: '@', replacement: '/src' },
      { find: /^element-plus$/, replacement: '/src/element.ts' },
    ],
  },
  // Separate large vendor groups before esbuild minification.
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          framework: ['vue', 'vue-router', 'pinia'],
          icons: ['@element-plus/icons-vue'],
          controls: ['element-plus/es/components/select/index.mjs', 'element-plus/es/components/dialog/index.mjs'],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
    watch: {
      // 排除本地测试临时目录（无头浏览器 profile / esbuild 临时文件），避免文件锁导致监听崩溃
      ignored: [
        '**/.tmp/**',
        '**/dist/**',
        '**/.pnpm-store/**',
        '**/node_modules/**',
        '**/scripts/**',
        '**/*.tmpdir/**',
      ],
    },
  },
})
