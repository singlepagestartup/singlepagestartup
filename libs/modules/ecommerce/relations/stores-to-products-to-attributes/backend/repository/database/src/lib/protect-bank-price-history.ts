import { getPostgresClient } from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  await db.begin(async (tx) => {
    await tx`CREATE OR REPLACE FUNCTION sps_ee_keep_bank_offer_price() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Conflict error. Deleting this record would erase a published bank price'
          USING ERRCODE = '23503';
      END $$`;
    // Parent deletes reach this relation through foreign-key cascades, bypassing its CRUD service.
    await tx`CREATE OR REPLACE TRIGGER sps_ee_keep_bank_offer_price
      BEFORE DELETE ON sps_ee_ss_to_ps_to_as_v04 FOR EACH ROW
      WHEN (pg_trigger_depth() > 0 AND OLD.variant = 'bank-price')
      EXECUTE FUNCTION sps_ee_keep_bank_offer_price()`;
  });
} finally {
  await db.end();
}
