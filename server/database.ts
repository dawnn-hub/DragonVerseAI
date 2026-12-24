import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL environment variable is required");

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
pool.on("error", error => console.error("Idle PostgreSQL connection failed", error.message));

// Trade routes use tagged templates. Bind each interpolation as a value.
export async function sql(parts: TemplateStringsArray, ...values: unknown[]) {
  const query = parts.reduce((text, part, i) => text + "$" + i + part);
  return (await pool.query(query, values)).rows;
}
