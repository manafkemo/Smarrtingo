// Dedicated Better Auth CLI entry for schema generation:
//   npx @better-auth/cli generate --config auth.ts
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer, jwt } from 'better-auth/plugins';
import { schema } from './src/db/schema';

export const auth = betterAuth({
  database: drizzleAdapter({} as never, {
    provider: 'sqlite',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  plugins: [bearer(), jwt()],
});
