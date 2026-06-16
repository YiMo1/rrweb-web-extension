import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'wxt'

export default defineConfig({
  srcDir: 'src',
  vite: () => ({
    plugins: [vue(), UnoCSS()],
  }),
  manifest: {
    name: 'rrweb',
    action: { default_title: 'rrweb extension' },
    permissions: ['storage'],
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['inject.ts'],
        world: 'MAIN',
      },
    ],
  },
  outDir: 'dist',
  entrypointsDir: 'entries',
})
