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
    // Soft deletion hides the entire offer through its parent without a cascade.
    await tx`CREATE OR REPLACE FUNCTION sps_ee_keep_bank_offer_parent() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM sps_ee_ss_to_ps_vn7 offer
          JOIN sps_ee_ss_to_ps_to_as_v04 price ON price.ss_to_ps_id = offer.id
          WHERE price.variant = 'bank-price' AND (
            (TG_TABLE_NAME = 'sps_ee_store' AND offer.se_id = OLD.id) OR
            (TG_TABLE_NAME = 'sps_ee_product' AND offer.pt_id = OLD.id)
          )
        ) THEN
          RAISE EXCEPTION 'Conflict error. Deleting this record would erase a published bank price'
            USING ERRCODE = '23503';
        END IF;
        RETURN NEW;
      END $$`;
    await tx`CREATE OR REPLACE TRIGGER sps_ee_keep_bank_store
      BEFORE UPDATE OF deleted_at ON sps_ee_store FOR EACH ROW
      WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
      EXECUTE FUNCTION sps_ee_keep_bank_offer_parent()`;
    await tx`CREATE OR REPLACE TRIGGER sps_ee_keep_bank_product
      BEFORE UPDATE OF deleted_at ON sps_ee_product FOR EACH ROW
      WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
      EXECUTE FUNCTION sps_ee_keep_bank_offer_parent()`;
  });
} finally {
  await db.end();
}
