/**
 * BDD Scenario: a visitor searches a large Russian catalogue (#478).
 * Given: 650 page paths contain the term and only the last page has it in its title.
 * When: the search service requests candidates for the visitor's query.
 * Then: page 650 ranks first among 12 distinct candidates.
 */
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { PageSearchDocument } from "@sps/host/models/page/backend/repository/database";
import { SearchRepository } from "@sps/host/models/page/backend/app/api/src/lib/repository/search";
import { DATABASE_OPTIONS } from "@sps/shared-utils";

it("ranks the title match on page 650 ahead of path-only matches", async () => {
  const client = postgres({ ...DATABASE_OPTIONS, max: 1 });
  const db = drizzle(client);
  const term = randomUUID().replaceAll("-", "");
  const scanId = randomUUID();
  const pathname = `/ru/${term}/650`;
  const rows = Array.from({ length: 650 }, (_, index) => ({
    pathname: `/ru/${term}/${String(index + 1).padStart(3, "0")}`,
    language: "ru",
    titleTerms: index === 649 ? [term] : [],
    pathTerms: [term],
    bodyTerms: [],
    scanId,
  }));
  const rollback = new Error("Roll back Page search fixtures");

  try {
    await db
      .transaction(async (tx) => {
        await tx.insert(PageSearchDocument).values(rows);
        const { candidates } = await new SearchRepository(tx).candidates([
          term,
        ]);
        expect(candidates[0]).toEqual({ pathname, language: "ru" });
        expect(candidates).toHaveLength(12);
        expect(new Set(candidates.map((page) => page.pathname)).size).toBe(12);
        throw rollback;
      })
      .catch((error) => {
        if (error !== rollback) throw error;
      });
    const result = await new SearchRepository(db).candidates([term]);
    expect(result.candidates).toEqual([]);
  } finally {
    await client.end({ timeout: 1 });
  }
});
