# Telegram App

`apps/telegram` is the Telegram transport adapter for SPS. It runs the grammY
bot process, receives Telegram updates, extracts Telegram-specific transport
data, and forwards authenticated facts into SPS backend modules. It is an
independent service; no `libs/modules/telegram` business module is required.

This app must stay thin. Domain behavior belongs to modules such as `rbac`,
`social`, `agent`, `billing`, and `notification`.

## Quick Start

1. Copy `.env.example` to `.env` and set the Telegram bot/runtime values:

   ```sh
   cp .env.example .env
   # edit TELEGRAM_SERVICE_BOT_TOKEN and related values
   # set TELEGRAM_SERVICE_WEBHOOK_SECRET to `openssl rand -hex 32`
   ```

2. Run the bot in development mode:

   ```sh
   nx run telegram:dev
   ```

3. Build the bot:

   ```sh
   nx run telegram:build
   ```

4. Start the production build:

   ```sh
   nx run telegram:start
   ```

## Structure

- `src/index.ts` - app entry point.
- `src/lib/app.ts` - Hono app composition for Telegram transport endpoints.
- `src/lib/telegram-bot.ts` - grammY adapter, update parsing, and transport ingestion.
- `src/lib/bootstrap.ts` - app bootstrap wiring.
- `src/lib/controller.ts` - Telegram HTTP controller layer.
- `src/lib/service.ts` - app-local service wiring.
- `.env.example` - Telegram app environment template.

## Environment

Main app-level variables are documented in `.env.example`:

- `TELEGRAM_SERVICE_BOT_TOKEN`
- `TELEGRAM_SERVICE_WEBHOOK_SECRET`
- `TELEGRAM_SERVICE_URL`
- `NEXT_PUBLIC_TELEGRAM_SERVICE_URL`
- `NEXT_PUBLIC_API_SERVICE_URL`
- `RBAC_SECRET_KEY`
- `RBAC_JWT_SECRET`

Subscription channel variables are also defined there when the bot must enforce
channel membership. `API_CORS_ALLOWED_ORIGINS` optionally limits the browser
origins the service answers for cross-origin requests, as in the API
(`apps/api/README.md`).

## Private storefront

Private chats use the same Ecommerce store as the web consultant. Select the
`primary` store in the store editor. If no store is marked `primary`,
the consultant uses the sole `default` store.

For a single conversation in Telegram, turn off **Threaded Mode** for the
storefront bot in BotFather. The consultant, orders and support share the
private chat. SPS keeps the selected Social thread as the buyer switches
through inline buttons or commands.

In a private chat, `/start` opens the current discussion or greets the buyer
as the store consultant. Ask what the store sells. A product button opens its description and
price, with an order action when the store offers checkout in chat. Placing
an order opens its Social thread. Type `exit`, `/exit` or `выйти` to return
to the consultant. Ask for your orders to see their statuses. Opening an order
restores its discussion and shows the latest message. Completed orders use
their store support thread.

grammY waits for private messages, files and button callbacks in the selected
discussion. A thread switch ends that grammY conversation. Each turn uses
`conversation.external` and a stable operation key, so replaying an update
cannot place a second order. RBAC resolves the buyer, verifies the thread and applies the same
dialog operation as the web consultant. Notification delivers the stored reply,
keyboard and attachments to the bound private chat. Group bot commands use the
Agent command catalog.

## Webhook and control route authentication

`TELEGRAM_SERVICE_WEBHOOK_SECRET` is the shared secret that makes an incoming
update attributable. Startup passes it to `setWebhook` as `secret_token`, and
the update handler compares it against the `X-Telegram-Bot-Api-Secret-Token`
header Telegram then attaches to every delivery. It must be at least 32
characters and the same value on every instance of a deployment; the service
refuses to start without it, because an unconfigured secret would make the
handler accept any unsigned POST.

Registration happens before the Agent command catalog is fetched, so an
unavailable API cannot hold back a registration the running handler already
depends on.

Rotating the secret means re-registering: change the value and either restart
the service or call `POST /api/telegram/run`. The previous value stops being
accepted the moment the new registration lands, and deliveries are rejected in
between.

`POST /api/telegram/run` and `POST /api/telegram/stop` are operator levers and
require the `X-RBAC-SECRET-KEY` header. `run` re-registers the webhook and
republishes the command catalog; `stop` deletes the registration and silences
the bot until something re-registers it.

In Docker/Swarm deployments, `env_file` injects the service environment and
the root `create_env.sh telegram deployment` command writes that process
environment to `apps/telegram/.env`. The Telegram runtime reads this `.env`
file directly; it does not require an `apps/telegram/.env.production` file.

Voice-note and audio-file transcription is owned by the API/RBAC social message
flow. Telegram downloads Telegram audio, converts it to MP3, and forwards that
file as a social message attachment; OpenAI credentials are configured on the
API service.

Audio normalization requires an `ffmpeg` binary available on the Telegram
service runtime path.

## Adapter Responsibilities

Allowed responsibilities in `apps/telegram`:

- Initialize the grammY bot and expose webhook/polling transport.
- On bot startup, read the effective command catalog from the Agent API through
  the Agent server SDK and publish it with Telegram `setMyCommands`. The request
  uses the internal RBAC service key; `apps/telegram` never imports or
  instantiates the Agent backend service.
- Serve the webhook endpoint before startup synchronization and retry command
  publication/webhook installation with bounded exponential backoff when the
  internal API or Telegram API is temporarily unavailable. Operational errors
  must redact bot credentials.
- Parse Telegram messages, files, payments, callback data, and topic metadata.
- Normalize only Telegram transport addressing before ingestion. A leading
  `@<bot-username>` is removed and any `/command@<bot-username>` becomes
  `/command`; the adapter does not interpret the command itself. Replies to the
  bot are also considered addressed in groups.
- Debounce a `/learn` request for 1.5 seconds and join its immediately following
  Telegram chunks only when chat, topic, and sender are identical. Telegram
  does not assign `media_group_id` to split text, so this command-scoped buffer
  creates one `social.message`, keeps ordered Telegram message ids in metadata,
  and prevents continuation chunks from triggering separate AI turns.
- Download Telegram voice/audio files, convert them to MP3, and ingest them as
  social message attachments.
- Bootstrap Telegram users, profiles, chats, and thread mapping through the
  RBAC subject Telegram bootstrap API.
- When a new command message needs a topic, send its bot ID, Telegram update ID
  and message timestamp to the Subject thread route with the service credential.
  A repeated update uses the recorded topic or reports pending reconciliation.
- Ingest incoming Telegram messages/actions into SPS as `social.message` or
  `social.action`, including thread-aware message ingestion. The transport does
  not choose an AI reply profile; Agent dispatches every automatic profile
  connected to the chat.
- Forward `/assistant`, `/cancel`, `/exit`, `/stop`, editor text, and persisted
  image attachments through that ingestion path in group chats. Agent owns the
  assistant's state machine and callbacks.
- Call RBAC/billing APIs only for transport-bound flows such as bootstrap,
  membership sync, checkout/payment webhook forwarding, and incoming message
  ingestion.

This app must not own domain command logic, chat/thread business rules, billing
rules, or agent behavior. Telegram normalization only removes transport
addressing. The Agent command registry decides whether a command belongs to the
`telegram-bot` profile or an `artificial-intelligence` profile. The
same startup-overridden registry supplies the group command menu, so command
execution and discovery cannot drift into separate BotFather configuration. The
RBAC/OpenRouter reaction pipeline owns `/learn`, profile-document relations,
explicit `@knowledge` retrieval, and replies exactly as it does for web-chat
messages.

## Module Boundaries

- `rbac.subject` owns authentication, subject/profile/chat bootstrap, and
  subject-scoped API access. The first group interaction that needs Agent
  bootstrap provisions one owner-specific `rbac.subject.variant="agent"` and one empty
  `social.profile.variant="artificial-intelligence"`; later interactions reuse
  those records.
- `social` owns chats, profiles, messages, actions, threads, and relations.
- `agent` owns bot command interpretation and agent-side replies.
- `agent` also owns assistant conversation entry, transitions, callback
  validation, page rendering, and the process-local session lifetime. API
  restart or idle expiry invalidates transient menus; users recover by running
  `/assistant` again.
- `billing` owns payment intent state and provider verification.
- `notification` owns outbound delivery to Telegram and other channels.

When changing Telegram behavior, update the module README where the behavior is
implemented. Keep this README focused on the Telegram app as a transport
adapter and its integration boundaries.

Outbound chat writes use the shared Notification rate limiter. Configure the same
KV store and `NOTIFICATION_TELEGRAM_*` settings as the API, including for local
development. The default is 25 messages/sec per bot, 1100 ms per private chat and
3100 ms per group/channel. Telegram `retry_after` is shared through Redis.
Payment/callback acknowledgements and polling are not delayed by the notification
budget. See [Notification delivery](../../libs/modules/notification/models/notification/README.md#delivery-retries-and-provider-limits).
