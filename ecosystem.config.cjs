/**
 * PM2 processes for Rampear on the server, both run from this folder and reading its `.env`:
 *
 *   rampear-web     the Astro server (dist/server/entry.mjs) on 127.0.0.1:4330, behind nginx
 *   rampear-worker  the worker (src/worker/main.ts through tsx): orders, payouts, deposits
 *
 * The server cannot build (its CPU lacks AVX2, which the Astro compiler needs), so `dist/` is
 * built elsewhere with APP_URL set to the public URL and copied over; see "Deploy" in the README.
 * A changed `.env` is read at the next restart: `pm2 restart rampear-web rampear-worker`.
 */
module.exports = {
  apps: [
    {
      name: 'rampear-web',
      script: './dist/server/entry.mjs',
      cwd: __dirname,
      env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '4330' },
      max_memory_restart: '500M',
    },
    {
      name: 'rampear-worker',
      script: './node_modules/tsx/dist/cli.mjs',
      args: 'src/worker/main.ts',
      cwd: __dirname,
      env: { NODE_ENV: 'production' },
      max_memory_restart: '400M',
    },
  ],
};
