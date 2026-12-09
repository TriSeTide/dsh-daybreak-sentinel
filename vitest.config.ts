import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { standardDecoratorPlugin } from './vitest.shared.ts'

const harnessRoot = fileURLToPath(new URL('./', import.meta.url))

// This package is a standalone consumer of the published DSH packages: workspace
// imports resolve through node_modules to the installed build (`lib/`), exactly
// the artifact plane the shipped profiles load. The decorator plugin is
// required because `@Remote` is a standard decorator that Vite's default
// parser does not accept.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [standardDecoratorPlugin()],
  // The installed client packages ship CSS Modules under `lib/`; make Vite
  // transform them instead of handing the `.css` imports to Node's ESM loader.
  css: true,
  ssr: { noExternal: ['@deepseek-ai/dsh-client-ui-primitives'] },
  server: {
    fs: { allow: [harnessRoot] },
    deps: { inline: ['@deepseek-ai/dsh-client-ui-primitives'] },
  },
  // `@deepseek-ai/dsh-client-ui-primitives` resolves to its installed package
  // and would otherwise load a second React copy in these specs.
  resolve: { dedupe: ['react', 'react-dom'] },
  test: {
    include: ['tests/**/*.spec.ts'],
    maxWorkers: 1,
    fileParallelism: false,
  },
})
