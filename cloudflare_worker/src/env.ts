export interface Env extends Omit<Cloudflare.Env, 'UPLOADTHING_TOKEN'> {
  UPLOADTHING_TOKEN?: string;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  SMARTTINGO_CORS_ORIGINS?: string;
}
