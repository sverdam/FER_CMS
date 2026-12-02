import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  // Public URL for admin cookies and absolute links. PUBLIC_URL wins; Render also sets RENDER_EXTERNAL_URL.
  url: env('PUBLIC_URL', env('RENDER_EXTERNAL_URL', '')),
  // Strapi 5: proxy.koa sets Koa app.proxy so X-Forwarded-* from Render's TLS proxy are trusted.
  proxy: {
    koa: true,
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});

export default config;
