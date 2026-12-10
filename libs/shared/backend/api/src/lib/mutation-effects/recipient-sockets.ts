import { randomUUID } from "node:crypto";
import { getPostgresNotificationBus } from "@sps/shared-backend-database-config";
import { logger } from "@sps/backend-utils";

export interface ISocketPrincipal {
  id: string;
  expiresAt: number;
  isCurrent?: () => Promise<boolean>;
}

interface IRecipientSocket {
  send(value: string): void;
}

interface ISocketBus {
  listen(channel: string, receive: (value: string) => void): Promise<unknown>;
  notify(channel: string, value: string): Promise<unknown>;
}

const channel = "sps_private_socket_delivery";

// The API accepting a message and the API holding its recipient's socket may
// be different processes. A live socket acknowledges the write on the same bus.
export class RecipientSockets {
  private readonly clients = new Map<IRecipientSocket, ISocketPrincipal>();
  private readonly waiting = new Map<string, (subjectId?: string) => void>();
  private readonly lastContact = new WeakMap<IRecipientSocket, number>();
  private listener?: Promise<unknown>;
  private readonly readySubjects = new WeakMap<IRecipientSocket, string>();
  private onSubscription?: (subjectId: string) => Promise<void>;

  constructor(
    private readonly bus: () => ISocketBus = getPostgresNotificationBus,
    private readonly acknowledgementMs = 1000,
  ) {}

  async connect(socket: IRecipientSocket, principal: ISocketPrincipal) {
    this.clients.set(socket, principal);
    this.confirm(socket);
    await this.listen();
  }

  confirm(socket: IRecipientSocket) {
    if (this.clients.has(socket)) this.lastContact.set(socket, Date.now());
  }

  configureSubscription(callback: (subjectId: string) => Promise<void>) {
    this.onSubscription = callback;
  }

  ready(socket: IRecipientSocket) {
    const principal = this.clients.get(socket);
    if (
      !principal ||
      !this.onSubscription ||
      this.readySubjects.get(socket) === principal.id
    )
      return;
    this.readySubjects.set(socket, principal.id);
    void this.onSubscription(principal.id).catch(() => {
      if (this.readySubjects.get(socket) === principal.id)
        this.readySubjects.delete(socket);
      logger.warn({ event: "websocket.private-subscription-failed" });
    });
  }

  disconnect(socket: IRecipientSocket) {
    this.readySubjects.delete(socket);
    this.clients.delete(socket);
  }

  private async listen() {
    this.listener ??= this.bus()
      .listen(channel, (value) => {
        void this.receive(value).catch(() =>
          logger.warn({ event: "websocket.private-delivery-failed" }),
        );
      })
      .catch((error) => {
        this.listener = undefined;
        throw error;
      });
    return this.listener;
  }

  private async receive(value: string) {
    const packet = JSON.parse(value);
    if (packet.ack) {
      this.waiting.get(packet.ack)?.(packet.subjectId);
      return;
    }
    const now = Date.now();
    if (packet.expiresAt <= now) return;
    const recipients = new Set<string>(packet.recipients ?? [packet.recipient]);
    const acknowledged = new Set<string>();
    await Promise.all(
      [...this.clients].map(async ([socket, principal]) => {
        if (principal.expiresAt <= now) {
          this.disconnect(socket);
          return;
        }
        if (
          !recipients.has(principal.id) ||
          now - (this.lastContact.get(socket) ?? 0) > 45_000
        )
          return;
        try {
          if (principal.isCurrent && !(await principal.isCurrent())) {
            if (this.clients.get(socket) === principal) this.disconnect(socket);
            return;
          }
          if (
            this.clients.get(socket) !== principal ||
            packet.expiresAt <= Date.now()
          )
            return;
          if (packet.frame) socket.send(JSON.stringify(packet.frame));
        } catch {
          if (this.clients.get(socket) === principal) this.disconnect(socket);
          return;
        }
        if (acknowledged.has(principal.id)) return;
        acknowledged.add(principal.id);
        await this.bus()
          .notify(
            channel,
            JSON.stringify({ ack: packet.request, subjectId: principal.id }),
          )
          .catch(() => {
            logger.warn({ event: "websocket.private-acknowledgement-failed" });
          });
      }),
    );
  }

  private async request(recipients: string[], frame?: Record<string, unknown>) {
    const expected = new Set(recipients);
    const online = new Set<string>();
    if (!expected.size) return online;
    const request = randomUUID();
    const expiresAt = Date.now() + this.acknowledgementMs;
    let timeout: ReturnType<typeof setTimeout>;
    try {
      await new Promise<void>((resolve, reject) => {
        this.waiting.set(request, (subjectId) => {
          const id =
            subjectId ??
            (frame && recipients.length === 1 ? recipients[0] : undefined);
          if (id && expected.has(id)) online.add(id);
          if (online.size === expected.size) resolve();
        });
        let published = false;
        timeout = setTimeout(() => {
          if (!frame && !published)
            reject(new Error("WebSocket presence unavailable"));
          else resolve();
        }, this.acknowledgementMs);
        void this.listen()
          .then(() => {
            if (Date.now() >= expiresAt) return;
            const destination = frame
              ? { recipient: recipients[0], frame }
              : { recipients };
            return this.bus()
              .notify(
                channel,
                JSON.stringify({ request, ...destination, expiresAt }),
              )
              .then(() => {
                published = true;
              });
          })
          .catch(reject);
      });
      return online;
    } finally {
      clearTimeout(timeout!);
      this.waiting.delete(request);
    }
  }

  /** Reachable authenticated subjects, without sending a notification to their browsers. */
  async online(recipients: string[]) {
    const ids = [...new Set(recipients)];
    // PostgreSQL notification payloads are limited to 8 KB.
    const probes: Promise<Set<string>>[] = [];
    for (let offset = 0; offset < ids.length; offset += 100)
      probes.push(this.request(ids.slice(offset, offset + 100)));
    return new Set(
      (await Promise.all(probes)).flatMap((online) => [...online]),
    );
  }

  async send(recipient: string, frame: Record<string, unknown>) {
    try {
      return (await this.request([recipient], frame)).has(recipient);
    } catch {
      return false;
    }
  }
}

export const recipientSockets = new RecipientSockets();
