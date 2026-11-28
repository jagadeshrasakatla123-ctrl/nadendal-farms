// TEXT SEARCH THAT WORKS THE SAME ON SQLITE AND POSTGRESQL
// SQLite's "contains" ignores upper / lower case; PostgreSQL's does not ("tom" would not find "Tomatoes").
// Use textMatch(word) in every Prisma search, so moving to PostgreSQL (DATABASE_URL="postgresql://…") keeps search working.
const POSTGRES = /^postgres(ql)?:/i.test(process.env.DATABASE_URL ?? "");

/** Prisma filter: the field contains `term`, ignoring upper / lower case on every database. */
export function textMatch(term: string): { contains: string } {
  // `mode` exists only in PostgreSQL's Prisma client, so it is added only there.
  return (POSTGRES ? { contains: term, mode: "insensitive" } : { contains: term }) as { contains: string };
}
