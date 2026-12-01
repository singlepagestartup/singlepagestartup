# Currency rate observations

Each observation records how many units of the quote currency equal one unit of the base currency. The source identifies the provider. The timestamp is the observation time supplied by that provider. The positive decimal rate is returned as a string.

The direction, provider, price kind and timestamp identify one observation. A price kind is reference, bid or ask. The Billing currency import service commits observations and its cursor together. The relation exposes read routes. Runtime observations are excluded from project dump and seed.

The standard Billing migration links historical observations to permanent pairs in place. Observation IDs, decimal values, times, providers and directions survive the upgrade. Original undifferentiated observations become reference prices. The legacy history SDK continues to return that original series.
