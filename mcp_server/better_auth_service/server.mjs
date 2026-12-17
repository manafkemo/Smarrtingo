import http from 'node:http';
import { getMigrations } from 'better-auth/db/migration';
import { toNodeHandler } from 'better-auth/node';
import {
  ALLOWED_ORIGINS,
  BETTER_AUTH_HOST,
  BETTER_AUTH_PORT,
  BETTER_AUTH_URL,
  auth,
} from './auth.mjs';

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS[0]);
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Expose-Headers', 'set-auth-token, Set-Auth-Token');
}

async function main() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  if (toBeCreated.length > 0 || toBeAdded.length > 0) {
    await runMigrations();
  }

  const handler = toNodeHandler(auth);

  const server = http.createServer((req, res) => {
    applyCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'smarttingo-better-auth', url: BETTER_AUTH_URL }));
      return;
    }

    void handler(req, res);
  });

  server.listen(BETTER_AUTH_PORT, BETTER_AUTH_HOST, () => {
    console.log(`Smarttingo Better Auth listening on ${BETTER_AUTH_URL}`);
  });
}

main().catch((err) => {
  console.error('Failed to start Better Auth service:', err);
  process.exit(1);
});
