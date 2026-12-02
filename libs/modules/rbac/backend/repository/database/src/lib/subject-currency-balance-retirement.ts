import type postgres from "postgres";

const retiredRoute = "/api/rbac/subjects-to-billing-module-currencies";
const retiredResources = [
  "public.sps_rc_ss_to_bg_me_cs_vvd",
  "public.sps_rc_subject_wallet_balance",
];

export async function retireSubjectCurrencyBalances(db: postgres.Sql) {
  await db.begin(async (tx) => {
    // Use the lock held by the earlier wallet cutover so the two cannot overlap.
    await tx`SELECT pg_advisory_xact_lock(hashtextextended('sps.provider-wallet-cutover', 0))`;

    const [source] = await tx<{ active: boolean; archived: boolean }[]>`
      SELECT
        to_regclass('public.sps_rc_ss_to_bg_me_cs_vvd') IS NOT NULL AS active,
        to_regclass('public.sps_rc_ss_to_bg_me_cs_vvd_legacy') IS NOT NULL AS archived
    `;

    if (source.active && source.archived) {
      throw new Error(
        "Active and archived Subject currency balance tables both exist.",
      );
    }

    if (source.active) {
      await tx`LOCK TABLE public.sps_rc_ss_to_bg_me_cs_vvd IN ACCESS EXCLUSIVE MODE`;

      // Preserve historical IDs and amounts. A duplicate ID rolls back the
      // transaction so a previously posted wallet balance cannot be overwritten.
      await tx`
        INSERT INTO public.sps_bg_wallet_currency (
          id, created_at, updated_at, variant, order_index, class_name,
          wallet_id, currency_id, amount
        )
        SELECT
          id, created_at, updated_at, variant, order_index, class_name,
          public.sps_rc_default_billing_wallet(st_id), bg_me_cy_id, amount::numeric
        FROM public.sps_rc_ss_to_bg_me_cs_vvd
      `;
      await tx`ALTER TABLE public.sps_rc_ss_to_bg_me_cs_vvd
        RENAME TO sps_rc_ss_to_bg_me_cs_vvd_legacy`;
      await tx`DROP TRIGGER IF EXISTS sps_consistency_rows
        ON public.sps_rc_ss_to_bg_me_cs_vvd_legacy`;
      await tx`DROP TRIGGER IF EXISTS sps_consistency_truncate
        ON public.sps_rc_ss_to_bg_me_cs_vvd_legacy`;
      const foreignKeys = await tx<{ conname: string }[]>`
        SELECT conname FROM pg_catalog.pg_constraint
        WHERE contype = 'f'
          AND conrelid = 'public.sps_rc_ss_to_bg_me_cs_vvd_legacy'::regclass
      `;
      for (const { conname } of foreignKeys) {
        await tx`ALTER TABLE public.sps_rc_ss_to_bg_me_cs_vvd_legacy
          DROP CONSTRAINT ${tx(conname)}`;
      }
    }

    await tx`DROP VIEW IF EXISTS public.sps_rc_subject_wallet_balance`;
    await tx`DROP FUNCTION IF EXISTS public.sps_rc_write_subject_wallet_balance()`;
    await tx`DELETE FROM public.sps_rc_permission
      WHERE type = 'HTTP'
        AND (path = ${retiredRoute} OR path LIKE ${retiredRoute + "/%"})`;

    await tx`UPDATE public.sps_rc_role role
      SET available_on_registration = false, updated_at = now()
      WHERE role.available_on_registration AND EXISTS (
        SELECT 1 FROM public.sps_rc_rs_to_ee_me_ps_cv3 assignment
        JOIN public.sps_ee_product product ON product.id = assignment.ee_me_pt_id
        WHERE assignment.re_id = role.id AND product.type = 'subscription'
          AND (role.slug, product.slug) IN (
            ('free-subscriber', 'free-subscription'), ('pro-subscriber', 'pro')
          )
      )`;

    // Capture releases still include the historical table name. Clear its
    // registry entry even on installs where the table was never created.
    for (const resource of retiredResources) {
      const removed = await tx`DELETE FROM sps_consistency.resource
        WHERE resource = ${resource}
        RETURNING resource`;
      const revisions = await tx`DELETE FROM sps_consistency.state
        WHERE id = ${"migration:" + resource}
        RETURNING id`;
      if (removed.length || revisions.length) {
        await tx`SELECT sps_consistency.bump(ARRAY[${resource + "|reset"}]::text[])`;
      }
    }
  });
}
