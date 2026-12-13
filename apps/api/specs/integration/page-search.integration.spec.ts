import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { PageSearchDocument } from "@sps/host/models/page/backend/repository/database";
import { SearchRepository } from "@sps/host/models/page/backend/app/api/src/lib/repository/search";
import { DATABASE_OPTIONS } from "@sps/shared-utils";

const databaseTest =
  process.env.SPS_PAGE_SEARCH_DATABASE_TEST === "1" ? it : it.skip;

databaseTest(
  "finds a localized document beyond the former 512-document limit",
  async () => {
    const client = postgres({ ...DATABASE_OPTIONS, max: 1 });
    const db = drizzle(client);
    const term = randomUUID().replaceAll("-", "");
    const scanId = randomUUID();
    const pathname = `/ru/${term}/650`;
    const rows = Array.from({ length: 650 }, (_, index) => ({
      pathname: `/ru/${term}/${index + 1}`,
      language: "ru",
      titleTerms: index === 649 ? [term] : [],
      pathTerms: [term],
      bodyTerms: [],
      scanId,
    }));
    const rollback = new Error("Roll back Page search fixtures");

    try {
      await expect(
        db.transaction(async (tx) => {
          await tx.insert(PageSearchDocument).values(rows);
          const repository = new SearchRepository(tx);
          const result = await repository.candidates([term]);
          expect(result.candidates).toHaveLength(12);
          expect(result.candidates[0]).toEqual({ pathname, language: "ru" });
          throw rollback;
        }),
      ).rejects.toBe(rollback);
      await expect(
        new SearchRepository(db).candidates([term]),
      ).resolves.toMatchObject({
        candidates: [],
      });
    } finally {
      await client.end({ timeout: 1 });
    }
  },
);
