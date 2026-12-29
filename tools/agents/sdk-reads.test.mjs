import test from "node:test";
import assert from "node:assert/strict";
import { inspectReads } from "./sdk-reads.mjs";

test("reports the two single-ID collection readers with their source locations", () => {
  const filters =
    "{ params: {filters:{ and:[{method:'eq',value:key,column:'id'}]}}}";
  const source = [
    "api.find(" + filters + ");",
    "<Product variant={'find'} apiProps={" + filters + "} />",
  ].join("\n");
  assert.deepEqual(
    inspectReads("Page.tsx", source).map((hit) => [hit.filename, hit.line]),
    [
      ["Page.tsx", 1],
      ["Page.tsx", 2],
    ],
  );
});

test("keeps relation filters, combined conditions and foreign IDs in the query", () => {
  assert.deepEqual(
    inspectReads(
      "reader.ts",
      `
    api.find({params:{filters:computedFilters}});
   api.find({params:{filters:{and:[{column:'productId',method:'eq',value:id}]}}});
   api.find({params:{filters:{and:[{column:'id',method:'eq',value:id},{column:'status',method:'eq',value:state}]}}});
   api.ecommerceModuleStoreFindByIdOrderFind({id,ecommerceModuleStoreId,params:{customerId}});
   api.findById({id, params:{filters:{and:[{column:'id',method:'eq',value:id}]}}});
 `,
    ),
    [],
  );
});

test("identifies each misplaced path ID while allowing its siblings", () => {
  const hits = inspectReads(
    "actions.ts",
    `
  api.ecommerceModuleStoreFindByIdProductFind({id,params:{ecommerceModuleStoreId,productId}});
  api.ecommerceModuleStoreFindByIdOrderFindByIdUpdate({id,ecommerceModuleStoreId,data:{orderId:chosen,customerId}});
 `,
  );
  assert.equal(hits.length, 2);
  assert.match(hits[0].reason, /params\.ecommerceModuleStoreId/);
  assert.match(hits[1].reason, /data\.orderId/);
});
