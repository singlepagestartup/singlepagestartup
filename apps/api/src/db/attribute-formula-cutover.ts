import { getPostgresClient } from "@sps/shared-backend-database-config";

interface IConflictingAttribute {
  id: string;
  slug: string;
}

interface ICutoverOptions {
  seededLegacyAttributeIds?: string[];
}

export async function cutoverAttributeFormulas(
  { seededLegacyAttributeIds = [] }: ICutoverOptions = {},
  db = getPostgresClient(),
) {
  const conflicts = await db.begin(async (tx) => {
    const [tables] = await tx`SELECT to_regclass('sps_ee_ae_ky') AS keys,
        to_regclass('sps_ee_ae_ks_to_as_v3g') AS links`;
    if (!tables.keys || !tables.links) {
      // The attribute model migrates before its relations on a fresh database.
      return [];
    }

    await tx`LOCK TABLE sps_ee_ae_ky, sps_ee_ae_ks_to_as_v3g, sps_ee_attribute
      IN SHARE ROW EXCLUSIVE MODE`;

    // A one-millisecond increment skips identical seed replays and keeps later dumps eligible.
    const conflicts = await tx<IConflictingAttribute[]>`
      WITH legacy AS (
        SELECT a.id, a.slug, a.formula, a.string,
          localized.english, localized.expression, localized.expression_count,
          localized.contains_non_text,
          EXISTS (
            SELECT 1 FROM sps_ee_ae_ks_to_as_v3g link
            JOIN sps_ee_ae_ky key ON key.id = link.ae_ky_id
            WHERE link.ae_id = a.id AND key.slug <> 'price_formula'
          ) AS shared
        FROM sps_ee_attribute a
        LEFT JOIN LATERAL (
          SELECT max(expression) FILTER (WHERE locale = 'en') AS english,
            max(expression) AS expression,
            count(DISTINCT expression) AS expression_count,
            bool_or(jsonb_typeof(value) <> 'string') AS contains_non_text
          FROM (
            SELECT locale, value,
              CASE WHEN jsonb_typeof(value) = 'string'
                AND value #>> '{}' ~ '[^[:space:]]'
                THEN value #>> '{}' END AS expression
            FROM jsonb_each(
              CASE WHEN jsonb_typeof(a.string) = 'object'
                THEN a.string ELSE '{}'::jsonb END
            ) AS locales(locale, value)
          ) AS expressions
        ) AS localized ON true
        WHERE EXISTS (
          SELECT 1 FROM sps_ee_ae_ks_to_as_v3g link
          JOIN sps_ee_ae_ky key ON key.id = link.ae_ky_id
          WHERE link.ae_id = a.id AND key.slug = 'price_formula'
            AND (key.field = 'string' OR (
              key.field = 'formula' AND a.id = ANY(${seededLegacyAttributeIds}::uuid[])
            ))
        )
      ), selected AS (
        SELECT *, coalesce(formula, english,
          CASE WHEN expression_count = 1 THEN expression END) AS native_formula
        FROM legacy
      ), cutover AS (
        SELECT *, CASE WHEN NOT shared AND NOT contains_non_text
            AND (expression_count = 0 OR (expression_count = 1 AND expression = native_formula))
          THEN '{}'::jsonb ELSE string END AS retained_strings
        FROM selected
      ), updated AS (
        UPDATE sps_ee_attribute a
        SET formula = cutover.native_formula, string = cutover.retained_strings,
          updated_at = a.updated_at + interval '1 millisecond'
        FROM cutover
        WHERE a.id = cutover.id AND (a.formula IS DISTINCT FROM cutover.native_formula
          OR a.string IS DISTINCT FROM cutover.retained_strings
          OR (cutover.native_formula IS NULL AND cutover.expression_count > 1))
      )
      SELECT id, slug FROM cutover
      WHERE native_formula IS NULL AND expression_count > 1
      ORDER BY slug`;

    await tx`UPDATE sps_ee_ae_ky SET field = 'formula',
      updated_at = updated_at + interval '1 millisecond'
      WHERE slug = 'price_formula' AND field = 'string'`;

    return conflicts;
  });

  for (const { id, slug } of conflicts) {
    console.warn(
      `Set a pricing formula for attribute ${slug} (${id}). Its saved translations contain different expressions and no English expression.`,
    );
  }
}

if (import.meta.main) {
  const db = getPostgresClient();
  try {
    await cutoverAttributeFormulas({}, db);
  } finally {
    await db.end();
  }
}
