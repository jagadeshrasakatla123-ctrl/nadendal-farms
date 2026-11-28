import "server-only";
import { PrismaClient } from "@prisma/client";

// One shared database connection for the whole app.
// (In development Next.js reloads files often; storing the client on
// globalThis stops it from opening hundreds of connections.)
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
