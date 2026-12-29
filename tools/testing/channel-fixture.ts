import type { getPostgresClient } from "@sps/shared-backend-database-config";

/** Delete a test-owned channel and only the messages left without a placement. */
export async function purgeChannelFixture(
  sql: ReturnType<typeof getPostgresClient>,
  id: string,
) {
  await sql.begin(async (tx) => {
    const rows =
      await tx`select me_id from sps_bt_cs_to_ms_34z where cl_id=${id}`;
    await tx`delete from sps_bt_channel where id=${id}`;
    if (rows.length) {
      await tx`delete from sps_bt_message m where m.id in ${tx(rows.map((row) => row.me_id))}
        and not exists (select 1 from sps_bt_cs_to_ms_34z l where l.me_id=m.id)`;
    }
  });
}
