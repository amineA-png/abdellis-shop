export type Env = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  ASSETS: Fetcher;
  TELEGRAM_TOKEN?: string;
  SESSION_SECRET: string;
};
