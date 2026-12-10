import { getPostgresClient } from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  await db`CREATE OR REPLACE FUNCTION public.sps_rc_default_billing_wallet(owner_id uuid)
    RETURNS uuid
    LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
    DECLARE result uuid;
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtextextended('rbac.default-wallet:' || owner_id::text, 0));

      SELECT wallet_id INTO result
      FROM public.sps_rc_subject_wallet
      WHERE subject_id = owner_id AND variant = 'default';

      IF NOT FOUND THEN
        INSERT INTO public.sps_bg_wallet DEFAULT VALUES RETURNING id INTO result;
        INSERT INTO public.sps_rc_subject_wallet(subject_id, wallet_id)
        VALUES (owner_id, result);
      END IF;

      RETURN result;
    END $$`;
} finally {
  await db.end();
}
