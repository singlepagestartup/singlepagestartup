# HTTP response cache

`HTTPCacheMiddleware` is the API host's HTTP cache entrypoint. It delegates to
the injected consistency runtime, which owns response envelopes, credential
partitioning and PostgreSQL generation checks. No alternate topic-based cache
or version counters are created.

Register authorization and query parsing before the cache middleware. Only
anonymous GET requests with a public Permission can use the response cache.
The controller's final private or no-store directive, a session cookie or a
failed response prevents storage. A private Permission always bypasses the cache.
Call `registerRoutes(app)` before
installing the cache middleware so the operator guard handles `/api/http-cache/clear`.
The API caches responses under a fixed key prefix. The operator route and
the API seed clear the same response keys, including entries from previous
releases. Sessions, OAuth clients and rate-limit counters keep their own keys.

The API host enables this middleware with `MIDDLEWARE_HTTP_CACHE=true`.
Consistency read tracking, committed-write delivery and WebSocket notifications
remain active when response caching is disabled.
