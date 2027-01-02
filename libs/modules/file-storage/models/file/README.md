# File Storage File Model

## Purpose

Files store uploaded media and metadata for images, videos, and documents.
Knowledge owns operations that rebuild Sources using a File.

## Public uploads and replacement

File Storage records a staged object's key in the Broadcast queue before writing
bytes. A replacement stores bytes at a new path and compares the previous path
under the File lock before publishing the new version. A failed replacement
leaves the previous version available. The cleanup job removes the staged
object after the attempt releases its lease or the lease expires.

## Delete, restore and destroy

For both public and private files, `DELETE /api/file-storage/files/:id` sets
`deletedAt` and keeps the bytes, links and permissions. Normal lists, counts, detail requests and content delivery exclude the
record. A previously valid ETag or byte range grants no access. Knowledge
invalidates derived text, and inline images need a visible publication placement.

Use `GET /api/file-storage/files/trash`, `/trash/count` and `/trash/:id`
under the File collection with the corresponding role grants. Private storage and
receipt restrictions still apply. Use the original ISO value of `deletedAt` in
the request body for either operation below. A stale value causes a conflict.

- `POST /api/file-storage/files/trash/:id/restore` checks the stored object before
  restoring access. The existing grants still determine who can read the File.
- `DELETE /api/file-storage/files/trash/:id` also requires `confirm: true`.
  PostgreSQL removes the record's HTTP grants, including private download
  and order artifact paths. The file service removes private bytes within the
  transaction and restores them on rollback. Other installations require
  their own explicit removal.

The worker checks for remaining references, including deleted aliases, before
removing an uploaded object. If the provider rejects deletion, the worker
retries after the lease expires. The Agent's Broadcast expiration run drains
pending cleanup. Legacy inline article photos, videos and downloadable attachments
live under `file-storage/dynamic` in `publication-images`, `publication-videos`
and `publication-downloads` respectively. Removing a
block detaches the file. A soft delete preserves the bytes. Destroy removes
them transactionally when the file has no remaining references.

## File transfer

When enabled, the repository exports JSON metadata for every File, including
deleted and private records. Keep the JSON and API image private. Deliver
the matching private directory and uploaded objects through the configured
storage. Seed checks identity for objects whose path encodes the File UUID.
Moving JSON alone does not copy the bytes.

Internal callers can pass an optional `requestId` to `createUpload` or
`storePublicImage` after checking access to the owning operation. Include that
operation and its resource in the key. A repeat with the same file returns the
File recorded in the upload receipt. The same key with changed input returns a
conflict. After a configuration check fails or the provider refuses the
write, the same key can reserve a new path immediately. A lost response keeps
the original reservation until cleanup checks the staged object. Ordinary
multipart uploads derive their staging keys on the API.

## Fields

- `id`: unique identifier (UUID).
- `file`: file path or URL.
- `containerClassName`: optional container CSS class name.
- `className`: optional CSS class name for media.
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `deletedAt` is the deletion timestamp or `null` for an active File.
- `variant`: display variant.
- `adminTitle`: title used in admin UI.
- `width`: media width.
- `height`: media height.
- `alt`: alternative text by language code.
- `title`: public display title by language code.
- `size`: file size.
- `extension`: file extension.
- `mimeType`: MIME type.

`alt` is a JSON object such as `{"en":"Poppies in bloom","ru":"Цветущие маки"}`.
Readers use the requested language, the configured default language, then `und`
for text whose language is unspecified. An explicit `""` marks an image as
decorative for that entry and stops fallback. `null`, an empty object, or a
missing key leave the corresponding text unspecified.

The API and seed importer store plain strings under `und`. When a previous
import left a string in the database, the API returns it under `und` without
rewriting the record. A metadata update that omits `alt` keeps the existing values.

In legacy Admin, the SEO block follows the file fields and precedes relations.
Admin V2 puts the same fields in the SEO tab between Details and Relations.
The public title uses the existing localized title fallback and appears in image
`title` attributes, media labels and document links. Explicitly decorative
images have an empty `alt` and omit the title attribute. Files without a public
title retain their previous display labels. Editing SEO preserves the stored
file URL and bytes. Use Replace file to upload another file.

## Image generation templates

The Host image generator reads receipt and product-attachment backgrounds by
saved File UUID through the server SDK. The File must match the requested
template variant. PNG, JPEG, WebP, GIF and AVIF bytes are accepted up to 5 MiB;
the MIME label and a file URL supplied in the render payload are not trusted.
The route uses ordinary File read access and adds no operator credentials.
The renderer receives an embedded image, so it does not fetch the internal API
address itself. Open Graph uses Host's fixed local favicon.

## Variants

- `default`: renders image/video output based on MIME type.
- `chat-attachment` shows an attachment in a message, file list or preview card.
- `find`: data-fetch wrapper for querying files.
- `admin-form`: admin create/edit form for file metadata.
- `admin-select-input`: admin select input for choosing a file.
- `admin-table`: admin table listing files.
- `admin-table-row`: admin row showing file fields.

The effective File service exposes stored-byte reads, path imports and transaction-bound reference/update locks for consuming services. Its repository owns File table SQL. Knowledge supplies its attachment policy before an import and before creating a Knowledge relation; File Storage remains independent of Knowledge.

## Attachment preview

`chat-attachment` uses the shared record reader and `FilePreview` UI adapter
for Knowledge and message attachments. A parent with an authorized File result
passes `dataSource="props"`; the card does not repeat the metadata query or
mount another Provider. The shared reader passes the loaded File to the
`index.tsx` renderer, which selects the File, variant, language and layout for
`client.tsx`. The client reader composes a lazy JSX text-reader slot and passes
it through `Component.tsx` to `ClientComponent.tsx`. Views do not import the
local reader; SDK bindings and request options stay above the client boundary.

The local `client.tsx` reads original text only while its preview is open using
`fileApi.previewText`. This separate byte query belongs to the shared React
Query client, carries File realtime topics and keys its result by ID, path and
`updatedAt`. It stays fresh for 60 seconds and is removed after 120 seconds
without observers. The original bytes do not enter the global action debug
snapshot. Both declared and streamed text sizes are limited to 2 MiB.

`fileApi.download({ src, signal? })` retrieves public original bytes without
credentials for PDF rendering and downloads. Message and Files sidebar layouts
show image thumbnails and open a larger image with zoom. Audio and video
attachments have native playback controls and can open in a larger viewer.
PDF.js renders PDF pages in the browser. Markdown offers formatted and source
views. Text files open in a scrolling text view. The viewer offers a download
for SVG, scripts and unrecognized formats.

Private work and employee chats use the same viewer. RBAC supplies a scoped
byte reader for the selected subject, thread, message and attachment. Protected
media uses a temporary browser URL after the viewer checks the file header.
The message and sidebar can also display older attachments with just an ID and
filename.

Opening an HTML attachment reads up to 2 MiB into an isolated document.
Inline JavaScript runs there. Scripts and stylesheets may load from
`cdn.tailwindcss.com`, `cdn.jsdelivr.net` and `cdnjs.cloudflare.com`.
Images can use absolute HTTPS URLs from any host, including URLs without a
filename extension. For File Storage, use the full public URL supplied with the
chat image. On a local installation this can be
`http://localhost:4000/public/file-storage/static/photo.png`. The browser fetches
each image directly and its host can see the viewer's IP. The original HTML
keeps its URLs when downloaded.

The attachment has an opaque origin. The enclosing frame restricts navigation
to data documents. The inherited content policy blocks fetch and WebSocket
connections. The viewer also offers the source text and the original download.

## Protected article media

`ProtectedMediaProvider` receives a principal/article/slot scope key from the
granted RBAC content boundary. Within that subtree, the registered
`authenticated-content` variant reads original bytes through `fileApi.content`
and displays a Blob URL. It receives already loaded metadata and does not add
a second record query or SDK Provider. Public `default` rendering is unchanged.

Byte queries belong to React Query, carry File realtime topics and the captured
API-host/principal scope, and are cancelled and removed when that scope closes.
The reader revokes each Blob URL on replacement or unmount. A 401, 403 or 404
also clears the cached Blob and revokes its URL immediately. A transient failure
keeps mounted media visible. The global action log never stores protected bytes.

### Reading file content by ID

The File collection lists IDs, slugs and timestamps of public-storage
records. A reader needs an exact HTTP GET Permission for
`/api/file-storage/files/<id>` to open a record. For a `protected` or
`publication-protected` upload this response contains only `id`, `adminTitle`
(the original filename), `mimeType`, `variant`, `createdAt` and `updatedAt`.
File Storage omits the storage path, checksum and source ID. Private chat,
order and knowledge files use their owning Subject operations.

The `content` SDK sends the caller's credentials to
`/api/file-storage/files/<id>/content` and supports cancellation. Public
storage reads require both the content route and the File read grant.

For a published public Widget, the same route can serve an image kept in
private storage. The server requires public access to the File metadata and
an exact public GET Permission for its content. A route template alone
cannot expose these bytes. Restricting the Widget, removing its last public
reference or returning to draft also stops new range requests.

On upgrades, preview the record permission migration before applying it.
It moves existing exact GET grants from the former `publication-content`
path to `content`, preserving IDs and role assignments. Resolve conflicting
grants explicitly before retrying.

The Host forwards private article downloads to
`/api/rbac/subjects/me/file-storage-module/files/<id>/content`. Assign the
reader's role to each method separately. Removing the stream grant stops the
next read even if the reader still has metadata access. To revoke the whole
attachment, revoke the placement, metadata, GET and HEAD grants together.

The local `/public/...` route checks guest access to every File record that
points to the requested object. A missing record, a restricted alias or a
protected receipt returns 404. Metadata and private bytes use
`Cache-Control: private, no-store`. Both byte routes sandbox directly opened
documents and serve HTML as an attachment. The storage provider controls
access and caching for its own object URLs.

With HTTP caching enabled, anonymous GET and HEAD requests can reuse a
public route decision in the API process. For WebP, JPEG, PNG, GIF and AVIF
directly under `file-storage/static` or the configured `FILE_STORAGE_FOLDER`,
the API can also reuse the guest file check. It still checks the canonical
path and file metadata on each read.
The decisions expire after `PUBLIC_READ_CACHE_TTL_MS` (default 30 seconds).
Any change delivered by Consistency invalidates them. A delivery delay,
credentials or a request with `Cache-Control: no-store` bypasses reuse.
The browser must revalidate a public image before reuse. An unchanged
image can return 304 only after access has been confirmed.

## Public Markdown

An eligible placement can link to media whose guest metadata specifies a
public path and non-empty alt text. The alt text labels the link. Private media,
legacy order receipts, and signed URLs with query parameters stay out of
public Markdown.

## Create from a URL

`POST /api/file-storage/files/create-from-url` takes the existing multipart
`data` JSON with a string `url`. The SDK remains `api.createFromUrl(...)`.
The API downloads the bytes through `fetchOutboundUrl`, then writes the file
only after a successful HTTP response within `FILE_STORAGE_MAX_UPLOAD_BYTES`.
Invalid input, forbidden destinations and unsuccessful remote responses answer
400; oversized downloads answer 413. This does not change multipart uploads
or the RBAC permission needed to call the route.

The File service also uses this guard when `readBytes` reads an HTTP(S) address
from saved file metadata, including reads through `/:uuid/content`. Updating a
File location therefore does not bypass the download policy. Its existing
`maxBytes` option (100 MiB by default) supplies the response cap; local stored
paths keep the existing filesystem path checks.

### Destination and redirect rules

- Only HTTP and HTTPS without URL user names/passwords are accepted. Local-file,
  S3, data and FTP schemes are refused before network or filesystem access.
- Every DNS answer must be public. Loopback, private, link-local/metadata, shared,
  multicast, reserved and documentation ranges are refused. IPv4-mapped IPv6
  follows IPv4 rules. IPv4-compatible, NAT64, Teredo and 6to4 destinations are
  refused rather than allowing embedded private addresses.
- Each connection uses the validated IP. The installed Undici client keeps the
  original hostname for Host, SNI and TLS certificate verification. A wrong name
  or untrusted certificate fails before HTTP headers or body are sent. The
  transport ignores environment proxies and global HTTP dispatchers.
- Redirects are checked individually, up to five hops. HTTPS cannot redirect to
  HTTP. A cross-origin GET/HEAD drops every caller-supplied header; a request
  retaining a body or mutation method cannot cross origins. Same-origin 307/308
  retains the body and headers; 303 and POST 301/302 become GET without a body.
- The deadline covers DNS, connection, headers, redirects and body reading.
  Cancellation from the incoming request is forwarded. An OS DNS lookup may
  finish after cancellation, but its answer cannot start a connection.
- Compressed and decoded bytes are bounded. Gzip, deflate and Brotli are decoded
  as streams; unsupported encoding chains are refused. A compressed small file
  cannot bypass the decoded-size limit. Connections and timers are released on
  success, rejection and cancellation.

The client is a direct root dependency, `undici@8.12.4`, imported through
`undici/index.js` to avoid Bun's partial built-in compatibility module. Native
Bun 1.3.6 fetch cannot combine IP pinning with pre-request hostname verification
using its custom certificate callback. No application-wide fetch replacement
or TLS-verification bypass is installed.

### Internal access

User downloads do not automatically trust every API/Host service route.
`POST /api/file-storage/files/generate` still works: the download handler permits
its exact server-constructed URL under
`HOST_SERVICE_URL/api/image-generator/image.png`, including the requested query.
That exception does not grant another internal path or a redirected internal URL.

Notification and SES can read an exact public file URL on
`NEXT_PUBLIC_API_SERVICE_URL`. The path must identify a file under `/public/`.
File Storage enforces guest visibility. Redirects undergo a fresh destination
check. Remote audio and media downloaded by OpenRouter use the same public
address checks as other external files.

Trusted Broadcast observer steps explicitly use `{ allowServiceOrigins: true }`.
They may call the origins of `API_SERVICE_URL`, `NEXT_PUBLIC_API_SERVICE_URL`,
`HOST_SERVICE_URL` and `NEXT_PUBLIC_HOST_SERVICE_URL`. Their writes and headers
still follow the redirect rules above. Access to configure observer messages
must remain restricted through RBAC.

| Variable                          | Default    | Meaning                                                                                                   |
| --------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| `OUTBOUND_URL_ALLOWED_ORIGINS`    | empty      | Additional trusted origins for every guarded caller. Each entry grants access to all paths on that origin |
| `OUTBOUND_URL_TIMEOUT_MS`         | `30000`    | Total deadline, including DNS and the complete response                                                   |
| `OUTBOUND_URL_MAX_RESPONSE_BYTES` | `52428800` | Default response limit. Uploads and audio transcription apply their own size limits                       |

Keep the allowlist empty unless an integration needs internal access. A user
with download permission can request any path on an explicitly allowed origin;
do not list an infrastructure or administrative service merely to make a URL
pass. Environment and policy options are controlled by server code, not request
fields. Calling `assertOutboundUrl` followed by ordinary `fetch` would lose IP
pinning; consumers must use `fetchOutboundUrl` for the whole operation.

### Scope of protection

These rules protect server-side downloading. They do not scan file contents for
malware, change access to stored files, or replace sandboxed HTML/SVG delivery.
HTTP remains permitted and has no TLS confidentiality; use HTTPS when transport
integrity matters. RBAC and deployment rate/concurrency limits remain necessary:
per-download limits do not impose a total memory or storage quota across callers.
Use network egress rules to restrict private services as an additional boundary,
especially where public IPs route back to internal systems or custom translation
prefixes are configured. Public IP fallback is not automatic: a failed selected
address fails that attempt rather than resolving the name a second time.

### Reproducing the security integration test

`tools/dev/outbound-url.test.ts` runs real HTTP/HTTPS servers and the real Hono
download handler with the local storage provider. Initial DNS answers and record
persistence are fixtures; the File service's CRUD base is stubbed so the test
opens no database connection. It checks the bytes written to disk, TLS before
HTTP, IP pinning against a localhost trap, redirects, cancellation, timeouts,
compressed limits and rejected imports. It uses no production credentials or
database. Authentication and RBAC are not exercised by this fixture app; it
tests the handler and the download boundary.

Run from the repository root with installed dependencies, Docker and OpenSSL.
The public-shaped subnet belongs only to this temporary `--internal` network:

```bash
fixture_dir=$(mktemp -d)
fixture_network="sps-outbound-test-$$"
cleanup() {
  docker network rm "$fixture_network" >/dev/null 2>&1 || true
  rm -rf "$fixture_dir"
}
trap cleanup EXIT

openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout "$fixture_dir/key.pem" -out "$fixture_dir/cert.pem" \
  -days 1 -subj /CN=download.test \
  -addext subjectAltName=DNS:download.test,DNS:other.test,DNS:localhost
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout "$fixture_dir/untrusted-key.pem" -out "$fixture_dir/untrusted-cert.pem" \
  -days 1 -subj /CN=download.test -addext subjectAltName=DNS:download.test

docker network create --internal --subnet 93.184.215.0/24 "$fixture_network"
docker run --rm --read-only --tmpfs /tmp \
  --network "$fixture_network" --ip 93.184.215.2 --workdir /workspace \
  --mount "type=bind,src=$PWD,dst=/workspace,readonly" \
  --mount "type=bind,src=$fixture_dir,dst=/certificates,readonly" \
  --env SPS_TEST_PUBLIC_IP=93.184.215.2 \
  --env SPS_TEST_CERTIFICATES=/certificates \
  --env NODE_EXTRA_CA_CERTS=/certificates/cert.pem \
  oven/bun:1.5.0 bun test --no-env-file tools/dev/outbound-url.test.ts
```

The fixture adds its generated CA to the trust store for this container run.
The tests verify that downloads reject a hostname mismatch and an untrusted
certificate before sending HTTP data.

## Private content

Protected uploads have a File ID and checksum in PostgreSQL. Their bytes live
in `apps/api/private` by default, next to `apps/api/public`. Git and Docker
builds exclude `apps/api/private`. Use `FILE_STORAGE_PRIVATE_DIRECTORY` to
configure another absolute directory outside public storage. If you have files
in the former default, `~/.local/share/singlepagestartup/private-files`, set
`FILE_STORAGE_PRIVATE_DIRECTORY` to the absolute path of that directory before
upgrading. Mount the same persistent directory for the API and workers, and
back it up alongside PostgreSQL.

Private GET verifies size and SHA-256 before streaming
the whole file or one byte range. HEAD checks the stored size and returns the
length without reading the body. Responses use `private, no-store`. A GET
reads the entire file in 64 KiB blocks to verify the checksum before sending
the first byte, even for a short range. For files up to 64 KiB, the API
reuses the verified bytes and preserves Content-Length. Larger files stream
from the same open handle. Keep files immutable while in use.
The operator multipart upload limit defaults to 50 MiB
(`FILE_STORAGE_MAX_UPLOAD_BYTES`). Larger lessons also need an appropriate
`API_MAX_REQUEST_BODY_BYTES` and proxy body limit. Allow room for multipart
headers. Upload validation buffers the file in memory.

Operators can upload a file with the server SDK's `fileApi.createPrivate`.
Pass `{ data: { file }, options: { headers: { "X-RBAC-SECRET-KEY": secret } } }`
from a server process. The response provides the File ID and metadata for a
`protected` record. Supported images, audio and video use the type detected
from the bytes. Other formats are delivered as downloads.

Use the returned ID in a [private article placement](../../../blog/relations/articles-to-file-storage-module-files/README.md#private-article-attachments).
The upload alone grants no access. Private reads use
[RBAC Subject authorization](../../../rbac/models/subject/README.md#private-files-in-articles-and-group-chats).
Keep the operator credential on the server. Projects can override
`createPrivateFile` and `privateContentResponse` in the
[Startup File service](backend/app/api/src/lib/service/startup/index.ts).

To migrate an existing public upload, create a private copy, assign rights,
update placements and verify playback with an authorized account. Retire
the public copy and purge cached copies only after checking all uses of
the original. Changing an article placement leaves the old URL accessible.

For personal uploads, [RBAC records upload ownership](../../../rbac/relations/subjects-to-file-storage-module-files/README.md).
For a new personal upload, the owner's personal role receives permission for
`GET /api/rbac/subjects/{subjectId}/file-storage-module/files/{fileId}/content`.
Every reader, including the owner, needs a role with a permission for
that exact path and HTTP method. The upload grants `HEAD` separately.
Order and thread
artifact routes continue to check access to the purchase or message.
