import { getPostgresClient } from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  await db.begin(async (tx) => {
    // Current writers create the pair and schedule together. Only an installation
    // of the earlier currency importer can have a rate or setting without them.
    const [legacy] = await tx`
      SELECT EXISTS (SELECT 1 FROM sps_bg_currency_rate WHERE pair_id IS NULL)
        OR EXISTS (
          SELECT 1 FROM sps_bg_currency c
          WHERE c.rate_quote_currency_id IS NOT NULL AND (
            NOT EXISTS (
              SELECT 1 FROM sps_bg_currency_pair p
              WHERE least(p.base_currency_id,p.quote_currency_id) = least(c.id,c.rate_quote_currency_id)
                AND greatest(p.base_currency_id,p.quote_currency_id) = greatest(c.id,c.rate_quote_currency_id)
            ) OR (c.rate_provider IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM sps_bg_currency_rate_source s
              WHERE s.base_currency_id=c.id AND s.quote_currency_id=c.rate_quote_currency_id
                AND s.provider=c.rate_provider
            ))
          )
        ) AS pending`;
    if (!legacy.pending) return;

    await tx`LOCK TABLE sps_bg_currency_rate, sps_bg_currency_pair, sps_bg_currency_rate_source IN SHARE ROW EXCLUSIVE MODE`;
    await tx`
      INSERT INTO sps_bg_currency_pair(base_currency_id,quote_currency_id)
      SELECT DISTINCT ON (least(base,quote),greatest(base,quote)) base,quote FROM (
        SELECT id base,rate_quote_currency_id quote,0 priority,created_at at
        FROM sps_bg_currency WHERE rate_quote_currency_id IS NOT NULL
        UNION ALL
        SELECT base_currency_id,quote_currency_id,1,observed_at FROM sps_bg_currency_rate
      ) origins ORDER BY least(base,quote),greatest(base,quote),priority,at,base ON CONFLICT DO NOTHING`;
    await tx`UPDATE sps_bg_currency_rate r SET pair_id=p.id FROM sps_bg_currency_pair p
      WHERE r.pair_id IS NULL AND least(r.base_currency_id,r.quote_currency_id)=least(p.base_currency_id,p.quote_currency_id)
        AND greatest(r.base_currency_id,r.quote_currency_id)=greatest(p.base_currency_id,p.quote_currency_id)`;
    await tx`INSERT INTO sps_bg_currency_rate_source(pair_id,base_currency_id,quote_currency_id,provider,enabled,interval_seconds,through,pending_through)
      SELECT p.id,c.id,c.rate_quote_currency_id,c.rate_provider,c.rate_fetch_enabled,c.rate_fetch_interval_seconds,
        CASE WHEN c.rate_fetch_checkpoint->>'provider'=c.rate_provider AND c.rate_fetch_checkpoint->>'quoteCurrencyId'=c.rate_quote_currency_id::text THEN (c.rate_fetch_checkpoint->>'through')::timestamptz END,
        CASE WHEN c.rate_fetch_checkpoint->>'provider'=c.rate_provider AND c.rate_fetch_checkpoint->>'quoteCurrencyId'=c.rate_quote_currency_id::text THEN (c.rate_fetch_checkpoint->>'pendingThrough')::timestamptz END
      FROM sps_bg_currency c JOIN sps_bg_currency_pair p ON
        least(c.id,c.rate_quote_currency_id)=least(p.base_currency_id,p.quote_currency_id) AND greatest(c.id,c.rate_quote_currency_id)=greatest(p.base_currency_id,p.quote_currency_id)
      WHERE c.rate_provider IS NOT NULL AND c.rate_quote_currency_id IS NOT NULL ON CONFLICT DO NOTHING`;
    await tx`INSERT INTO sps_bg_currency_rate_source(pair_id,base_currency_id,quote_currency_id,provider)
      SELECT DISTINCT pair_id,base_currency_id,quote_currency_id,provider FROM sps_bg_currency_rate ON CONFLICT DO NOTHING`;
  });
} finally {
  await db.end();
}
