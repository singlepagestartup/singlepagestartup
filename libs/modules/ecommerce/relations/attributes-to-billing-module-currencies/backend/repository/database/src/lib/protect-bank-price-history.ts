import { getPostgresClient } from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  await db.begin(async (tx) => {
    await tx`CREATE OR REPLACE FUNCTION sps_ee_keep_bank_price_currency() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Conflict error. Deleting this record would erase a published bank price'
          USING ERRCODE = '23503';
      END $$`;
    // Parent deletes reach this relation through foreign-key cascades, bypassing its CRUD service.
    await tx`CREATE OR REPLACE TRIGGER sps_ee_keep_bank_price_currency
      BEFORE DELETE ON sps_ee_as_to_bg_me_cs_6bg FOR EACH ROW
      WHEN (pg_trigger_depth() > 0 AND OLD.variant IN ('bank-base-currency', 'bank-quote-currency'))
      EXECUTE FUNCTION sps_ee_keep_bank_price_currency()`;
    // Keep this cross-module reference check with the owner of bank prices.
    await tx`CREATE OR REPLACE FUNCTION sps_ee_keep_quoted_currency() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM sps_ee_as_to_bg_me_cs_6bg
          WHERE bg_me_cy_id = OLD.id AND variant IN ('bank-base-currency', 'bank-quote-currency')
        ) THEN
          RAISE EXCEPTION 'Conflict error. Deleting this record would erase a published bank price'
            USING ERRCODE = '23503';
        END IF;
        RETURN NEW;
      END $$`;
    await tx`CREATE OR REPLACE TRIGGER sps_ee_keep_quoted_currency
      BEFORE UPDATE OF deleted_at ON sps_bg_currency FOR EACH ROW
      WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
      EXECUTE FUNCTION sps_ee_keep_quoted_currency()`;
  });
} finally {
  await db.end();
}
