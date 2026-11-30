# Currency rate observations

Each observation records how many units of the quote currency equal one unit of the base currency. The source identifies the provider. The timestamp is the observation time supplied by that provider. The positive decimal rate is returned as a string.

The pair, provider and timestamp identify one observation. The Billing currency import service commits observations and its cursor together. The relation exposes read routes. Runtime observations are excluded from project dump and seed.
