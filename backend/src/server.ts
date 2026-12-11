import "dotenv/config";
import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { prisma } from "./db/prisma.js";

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`TOLIV backend listening on http://${env.HOST}:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
