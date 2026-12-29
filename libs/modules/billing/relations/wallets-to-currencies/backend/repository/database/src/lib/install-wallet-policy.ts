import { sql } from "drizzle-orm";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";

export const balancePrecision = sql`CREATE OR REPLACE FUNCTION sps_bg_check_wallet_currency() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE digits integer;
      BEGIN
        SELECT CASE WHEN lower(slug)='telegram-star' THEN 0 ELSE coalesce(minor_unit_digits,2) END
          INTO digits FROM sps_bg_currency WHERE id=NEW.currency_id FOR SHARE;
        PERFORM 1 FROM sps_bg_wallet WHERE id=NEW.wallet_id FOR UPDATE;
        IF trunc(NEW.amount,digits)<>NEW.amount THEN
          RAISE EXCEPTION 'Validation error. Amount exceeds currency precision' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
      END $$`;

if (import.meta.main) {
  const db = getDrizzle({});
  try {
    await db.transaction(async (tx) => {
      // The Currency service checks a precision change before update. These constraints
      // also protect balance writes through the legacy SQL view and concurrent imports.
      await tx.execute(sql`CREATE OR REPLACE FUNCTION sps_bg_check_currency_precision() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE digits integer; previous integer;
      BEGIN
        digits := CASE WHEN lower(NEW.slug)='telegram-star' THEN 0 ELSE coalesce(NEW.minor_unit_digits,2) END;
        previous := CASE WHEN lower(OLD.slug)='telegram-star' THEN 0 ELSE coalesce(OLD.minor_unit_digits,2) END;
        IF digits < previous AND (
          EXISTS (SELECT 1 FROM sps_bg_wallet_currency WHERE currency_id=NEW.id AND trunc(amount,digits)<>amount)
          OR EXISTS (SELECT 1 FROM sps_bg_transaction t
            JOIN sps_bg_transaction_currency denomination ON denomination.transaction_id=t.id AND denomination.variant='denomination'
            WHERE denomination.currency_id=NEW.id AND t.state='held' AND
            (coalesce(denomination.precision,12)>digits OR EXISTS (SELECT FROM unnest(ARRAY[t.amount,t.advance_amount]) quantity WHERE trunc(quantity,digits)<>quantity)))
        ) THEN RAISE EXCEPTION 'Conflict error. Balance or open obligation exceeds the proposed currency precision' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
      END $$`);
      await tx.execute(sql`CREATE OR REPLACE TRIGGER sps_bg_currency_precision_change BEFORE UPDATE OF minor_unit_digits,slug ON sps_bg_currency
      FOR EACH ROW EXECUTE FUNCTION sps_bg_check_currency_precision()`);
      // Compatibility views and administrative top-ups write the same balance table.
      await tx.execute(balancePrecision);
      await tx.execute(sql`CREATE OR REPLACE TRIGGER sps_bg_wallet_currency_policy
      BEFORE INSERT OR UPDATE OF wallet_id,currency_id,amount ON sps_bg_wallet_currency
      FOR EACH ROW EXECUTE FUNCTION sps_bg_check_wallet_currency()`);
    });
  } finally {
    await getPostgresClient().end();
  }
}
