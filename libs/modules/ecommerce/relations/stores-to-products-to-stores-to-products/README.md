# Links between store offers

An offer is a store’s Product listing with its SKU, prices, stock and delivery settings. The `stores-to-products-to-stores-to-products` relation links two such listings. Both `sourceStoresToProductsId` and `targetStoresToProductsId` reference `stores-to-products.id`. Deleting either offer deletes the link. The API route is `/api/ecommerce/stores-to-products-to-stores-to-products`.

The `delivery` and `add-on` variants attach a contractor’s service to the source Product. Quotes use these links for all SKUs of the Product, including links from an archived offer. A contractor in another store supplies a separate service Product. The recurrence (`first` or `each`) determines which shipments include the charge.

The `fulfilled-by` variant points to a provider SKU for the same service Product in the same store. A service offer has at most one such link. Without one, its own store performs the service.

A reused service offer has one role and recurrence across the source Product's links. Relation writes serialize by target service and reject conflicting definitions. Quotes also reject conflicting legacy links, so their charge cannot depend on which SKU's link was read first.

The relation service validates create, update, find-or-create insertions and seed writes through injected offer and Product readers. The repository owns the transaction, target-service advisory lock, ordered shared offer and Product row locks, and the update row lock. Validation and the write run inside that same transaction.
