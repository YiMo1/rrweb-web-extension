import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig, loadEnv } from 'vite'
import webExtension, { readJsonFile } from 'vite-plugin-web-extension'

import type { PackageJson } from 'type-fest'

const env = loadEnv('', __dirname, '')
export default defineConfig({
  root: 'src',
  plugins: [
    vue(),
    UnoCSS(),
    webExtension({
      manifest() {
        const rawManifest = readJsonFile('./src/manifest.json')
        const packageJson = readJsonFile('./package.json') as PackageJson
        return { ...rawManifest, version: packageJson.version }
      },
      webExtConfig: {
        chromiumBinary: env['webExtConfig.chromiumBinary'],
        target: env['webExtConfig.target'] as any,
        startUrl: env['webExtConfig.startUrl'],
      },
    }),
  ],
  build: {
    outDir: '../dist',
  },
})
