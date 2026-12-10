-- Only a connection belonging to the agent itself can remain available for work.
-- Technical connections keep their original IDs for posted transactions and executions.
UPDATE sps_rc_ss_to_is_h58 AS connection
SET variant = 'provider-connection-history', active = false
WHERE connection.variant = 'provider-connection'
  AND NOT EXISTS (
    SELECT 1 FROM sps_rc_subject AS agent
    JOIN sps_rc_ss_to_is_h58 AS owner ON owner.st_id = agent.id
    WHERE agent.id = connection.st_id AND agent.variant = 'agent'
      AND owner.variant = 'provider-owner' AND owner.iy_id = connection.iy_id
  );
--> statement-breakpoint
UPDATE sps_rc_ss_to_is_h58 AS connection
SET terms = models.terms
FROM (
  SELECT st_id, iy_id, jsonb_agg(jsonb_build_object(
    'capability', capability, 'model', model, 'terms', terms
  ) ORDER BY capability, model, id) AS terms
  FROM sps_rc_ss_to_is_h58 WHERE variant = 'provider-assignment'
  GROUP BY st_id, iy_id
) AS models
WHERE connection.variant = 'provider-connection'
  AND connection.st_id = models.st_id AND connection.iy_id = models.iy_id;
--> statement-breakpoint
UPDATE sps_rc_ss_to_is_h58 SET terms = '[]'::jsonb
WHERE variant = 'provider-connection' AND terms IS NULL;
--> statement-breakpoint
DO $migration$
DECLARE
  retired text[] := ARRAY['provider-owner', 'provider-default', 'provider-assignment'];
BEGIN
  IF to_regclass('sps_rc_identity_connection_transaction') IS NOT NULL THEN
    IF EXISTS (
      SELECT FROM sps_rc_identity_connection_transaction AS t
      JOIN sps_rc_ss_to_is_h58 AS link ON link.id = t.subjects_to_identities_id
      WHERE link.variant = ANY(retired)
    ) THEN RAISE EXCEPTION 'A retired assignment has a financial reference'; END IF;
  END IF;
  IF to_regclass('sps_rc_execution') IS NOT NULL THEN
    IF EXISTS (
      SELECT FROM sps_rc_execution AS e
      JOIN sps_rc_ss_to_is_h58 AS link ON link.id = e.provider_connection_id
      WHERE link.variant = ANY(retired)
    ) THEN RAISE EXCEPTION 'A retired assignment has an execution reference'; END IF;
  END IF;
  DELETE FROM sps_rc_ss_to_is_h58 WHERE variant = ANY(retired);
END;
$migration$;
