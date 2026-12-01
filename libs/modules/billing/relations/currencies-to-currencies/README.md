# Currency pairs and rate observations

Two distinct Billing currencies form one permanent pair. The first registration sets its base and quote currencies. Registering them in reverse reuses the pair ID. Each provider can report in either direction.

The pair owns polling schedules and observation history. A schedule identifies the direction and provider, the polling interval and the last successful import. Disabling it retains the observations. An observation records the provider’s positive decimal rate, the time it reported and whether the price was a reference, bid or ask. The importer commits the observations and its cursor together.

In Admin, open **Billing → Currency pairs and rates** to register a pair. Leave the provider empty when the bank sets its own price manually. Operators can add a provider, change its polling interval, fetch observations or read daily prices. Each currency’s edit form also lists sources in both directions. The Subject API checks the administrator role before listing, modifying or refreshing sources.

A bank publishes its executable bid and ask in an Ecommerce Store offer version. The version may cite the observation that informed its price. A later observation only extends the Billing history. Existing quotes and transactions use their recorded offer version and amounts.

The public relation GET endpoints continue to return observations. The Currency SDK exposes history and UTC daily candles. Runtime observations and cursor positions are excluded from project dump and seed.

The relation keeps the three existing PostgreSQL tables and their Drizzle journals. Installations with earlier single-source settings or observations without pair IDs receive their missing associations during migration. The existing IDs, values and observation times are preserved. Fresh installations skip this data transfer.
