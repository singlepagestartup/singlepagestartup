/**
 * BDD Suite: Page seed identity.
 * Given: one Page shared by all locales.
 * When: a snapshot changes its URL or an older dump omits its slug.
 * Then: the seed updates the existing page and keeps its local ID.
 */
import { createHash } from "node:crypto";
import { Configuration } from "./configuration";

it.each([
  { slug: "about", url: "/company", language: undefined },
  { slug: undefined, url: "/about", language: "en" },
  { slug: undefined, url: "/about", language: "ru" },
  { slug: undefined, url: "/about", language: undefined },
])(
  "reuses the Page when seeding slug $slug, URL $url and language $language",
  async ({ slug, url, language }) => {
    const rows = [
      {
        id: "page",
        url: "/about",
        slug: "about",
        language: "en",
        title: "About",
      },
      {
        id: "other",
        url: "/contacts",
        slug: "contacts",
        language: "en",
        title: "Contacts",
      },
    ];
    const filter = new Configuration().repository.seed.filters![0];
    const dump = { id: "snapshot-page", url, slug, language };
    expect(filter.value({ seeds: [], entity: { db: rows, dump } })).toEqual(
      "about",
    );
  },
);

it("adopts the dump slug only while the existing URL has its backfilled slug", () => {
  const filter = new Configuration().repository.seed.filters![0];
  const url = "/company";
  const initial = `page-${createHash("sha256").update(url).digest("hex")}`;
  const dump = { url, slug: "company" };
  const page = { url, slug: initial };
  const match = (db: (typeof page)[]) =>
    filter.value({ seeds: [], entity: { dump, db } });

  expect(match([page])).toBe(initial);
  expect(match([{ url, slug: "edited-by-owner" }])).toBe(dump.slug);
  expect(match([page, { url: "/previous", slug: dump.slug }])).toBe(dump.slug);
});
