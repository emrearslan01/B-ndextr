import { configErrors, createApp } from './app';
import type { Env } from './env';
import { log } from './lib/log';
import { runScheduled } from './services/cron';

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(controller, env, ctx) {
    if (configErrors(env).length > 0) {
      log.error('cron.skipped_misconfigured', { cron: controller.cron });
      return;
    }
    ctx.waitUntil(runScheduled(env, controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
