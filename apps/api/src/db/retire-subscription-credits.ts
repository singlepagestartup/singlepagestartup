import { getPostgresClient } from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  // Keep order lines and receipts readable. End renewals only when every line
  // belongs to a retired subscription or another retired credit product.
  await db`
    WITH credit_products AS (
      SELECT DISTINCT product_attribute.pt_id
      FROM sps_ee_ps_to_as_c2s product_attribute
      JOIN sps_ee_ae_ks_to_as_v3g attribute_key USING (ae_id)
      JOIN sps_ee_ae_ky key ON key.id = attribute_key.ae_ky_id
      WHERE key.type IN ('topup', 'referral-topup')
    ), retired_offers AS (
      SELECT offer.id, offer.pt_id
      FROM sps_ee_ss_to_ps_vn7 offer
      WHERE (offer.settings @> '{"initialGrant": true}'
        OR offer.pt_id IN (SELECT pt_id FROM credit_products))
        AND NOT coalesce(offer.settings @> '{"walletDeposit": true}', false)
    ), retired_products AS (
      SELECT DISTINCT retired.pt_id
      FROM retired_offers retired
      WHERE NOT EXISTS (
        SELECT 1 FROM sps_ee_ss_to_ps_vn7 other
        WHERE other.pt_id = retired.pt_id AND other.id NOT IN (SELECT id FROM retired_offers)
      )
    ), close_offers AS (
      UPDATE sps_ee_ss_to_ps_vn7 offer
      SET settings = (coalesce(offer.settings, '{}'::jsonb) - 'initialGrant' - 'initialGrantLegacyHistory')
        || CASE WHEN offer.id IN (SELECT id FROM retired_offers)
                THEN '{"closedForNewOrders": true}'::jsonb ELSE '{}'::jsonb END,
        updated_at = now()
      WHERE offer.settings ?| ARRAY['initialGrant', 'initialGrantLegacyHistory']
        OR (offer.id IN (SELECT id FROM retired_offers)
          AND NOT coalesce(offer.settings @> '{"closedForNewOrders": true}', false))
    ), hide_products AS (
      UPDATE sps_ee_product SET variant = 'hidden', updated_at = now()
      WHERE id IN (SELECT pt_id FROM retired_products) AND variant <> 'hidden'
    ), retired_lines AS (
      SELECT line.or_id, line.id, product.type FROM sps_ee_os_to_ps_d4c line
      JOIN sps_ee_product product ON product.id = line.pt_id
      WHERE line.offer_id IN (SELECT id FROM retired_offers)
        OR (line.offer_id IS NULL AND line.pt_id IN (SELECT pt_id FROM retired_products))
    )
    UPDATE sps_ee_order purchase SET subscription_revoked_at = now(), updated_at = now()
    WHERE purchase.type = 'history' AND purchase.subscription_revoked_at IS NULL
      AND purchase.status NOT IN ('canceled', 'completed')
      AND EXISTS (SELECT 1 FROM retired_lines l WHERE l.or_id = purchase.id AND l.type = 'subscription')
      AND NOT EXISTS (
        SELECT 1 FROM sps_ee_os_to_ps_d4c line WHERE line.or_id = purchase.id
          AND NOT EXISTS (SELECT 1 FROM retired_lines l WHERE l.id = line.id)
      )
  `;
} finally {
  await db.end();
}
