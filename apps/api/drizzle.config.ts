import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes SQL migrations to ./migrations; wrangler applies them
// (`pnpm db:migrate:local` / `db:migrate:remote`, see wrangler.toml migrations_dir).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
});
