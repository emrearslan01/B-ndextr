// esbuild comes with wrangler; take that copy instead of adding a dependency of our own.
import { createRequire } from 'node:module';

const root = createRequire(import.meta.url);
export const { build } = createRequire(root.resolve('wrangler/package.json'))('esbuild');
