/**
 * BDD Scenario: выбор истории при приглашении в чат.
 * Given: владелец перетащил два файла на набранный текст, убрал фото и отправил оставшийся файл до приглашения второго пользователя.
 * When: участник без доступа к истории открывает чат. Владелец отправляет ещё одно сообщение.
 *       Затем он приглашает того же человека со всей историей и отзывает доступ.
 * Then: в открытом чате без перезагрузки появляется только новое сообщение. Со всей историей он читает
 *       оба сообщения и скачивает исходный файл. После отзыва у участника пропадает
 *       чат и перестаёт работать сохранённая ссылка. Владелец по ней получает файл
 *       до удаления чата, после которого обсуждение и оба сообщения попадают в корзину.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { prepareHistoryChat } from "./chat-history-fixture";
import { register } from "./registration.mjs";
import { session } from "./session.mjs";
import { steps } from "./steps.mjs";
import { browserVisitors } from "./visitors.mjs";

const visitors = browserVisitors();

async function registeredVisitor() {
  const visitor = await visitors.arrive();
  visitor.page.setDefaultTimeout(120000);
  await register(visitor.page, visitors.servers, visitors.account());
  // The registration redirect may still have its own session request in
  // flight. Open the chat in a fresh tab with the same browser identity.
  const page = await visitor.page.context().newPage();
  page.setDefaultTimeout(120000);
  await visitor.page.close();
  expect(await session(page, true)).toBe(visitor.id);
  return { page, id: visitor.id };
}

async function downloadFile(page, attachment) {
  const { preview, download } = await steps.saveChatAttachment(
    page,
    attachment.name,
  );
  expect(preview).toBe(attachment.buffer.toString());
  expect(download.suggestedFilename()).toBe(attachment.name);
  expect(await Bun.file(await download.path()).bytes()).toEqual(
    new Uint8Array(attachment.buffer),
  );
  return download.url();
}

function readFile(page, url, init = {}) {
  return page.evaluate(
    async ({ url, init }) => {
      const response = await fetch(url, {
        ...init,
        cache: "no-store",
        redirect: "error",
      });
      return {
        status: response.status,
        filename: response.headers.get("content-disposition"),
        range: response.headers.get("content-range"),
        bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
      };
    },
    { url, init },
  );
}

const part = { headers: { Range: "bytes=2-6" } };

async function expectNoFile(page, url, status) {
  for (const init of [{}, { method: "HEAD" }, part]) {
    expect(await readFile(page, url, init)).toEqual({
      status,
      bytes: [],
      filename: null,
      range: null,
    });
  }
}

test("chat.history · Приглашённый участник получает прежние сообщения и файл только по выбору владельца", async () => {
  const owner = await registeredVisitor();
  const member = await registeredVisitor();
  expect(member.id).not.toBe(owner.id);

  const chat = await prepareHistoryChat(owner.id, member.id);
  try {
    const previous = "До приглашения " + randomUUID();
    const current = "После приглашения " + randomUUID();
    const attachment = {
      name: chat.filename,
      mimeType: "text/plain",
      buffer: Buffer.from("Draft " + randomUUID()),
    };
    await steps.openHistoryChat(owner.page, chat.title);
    const { default: sharp } = await import("sharp");
    const photo = {
      name: "reference.avif",
      mimeType: "image/avif",
      buffer: await sharp({
        create: { width: 72, height: 48, channels: 3, background: "coral" },
      })
        .avif()
        .toBuffer(),
    };
    const draft = await steps.dropChatFiles(owner.page, previous, [
      photo,
      attachment,
    ]);
    expect(draft.text).toBe(previous);
    expect(draft.files).toEqual([photo.name, attachment.name]);
    await steps.removeDraftAttachment(owner.page, photo.name);
    await steps.submitChatDraft(owner.page, previous);
    const url = await downloadFile(owner.page, attachment);
    expect(new URL(url).origin).toBe(visitors.servers.host);
    expect(new URL(url).pathname).toStartWith("/api/private-media/files/");
    await expectNoFile(member.page, url, 403);

    await steps.closeChatAttachment(owner.page);
    expect(await steps.inviteToChat(owner.page, chat.recipient, "future")).toBe(
      false,
    );
    await steps.openHistoryChat(member.page, chat.title);
    expect(await steps.readThreadMessages(member.page)).toEqual([]);
    await steps.sendChatMessage(owner.page, current);
    member.page.setDefaultTimeout(10000);
    const recent = await steps.readChatHistory(member.page);
    member.page.setDefaultTimeout(120000);
    expect(await steps.readThreadMessages(member.page)).toEqual([
      expect.stringContaining(current),
    ]);
    expect(recent.screen).not.toContain(previous);
    expect(recent.screen).not.toContain(attachment.name);
    await expectNoFile(member.page, url, 403);

    await steps.revokeChatAccess(owner.page);
    await steps.inviteToChat(owner.page, chat.recipient, "all");
    await steps.openHistoryChat(member.page, chat.title);
    const full = await steps.readChatHistory(member.page);
    expect(full.messages).toContain(previous);
    expect(full.messages).toContain(current);
    expect(full.messages).toContain(attachment.name);
    const original = await readFile(member.page, url);
    expect(original.status).toBe(200);
    expect(original.filename).toContain(attachment.name);
    expect(original.bytes).toEqual(Array.from(attachment.buffer));
    expect(await downloadFile(member.page, attachment)).toBe(url);
    const metadata = await readFile(member.page, url, { method: "HEAD" });
    expect(metadata.status).toBe(200);
    expect(metadata.filename).toContain(attachment.name);
    const range = await readFile(member.page, url, part);
    expect(range.status).toBe(206);
    expect(range.range).toBe("bytes 2-6/" + attachment.buffer.length);
    expect(range.bytes).toEqual(Array.from(attachment.buffer.subarray(2, 7)));

    await steps.revokeChatAccess(owner.page);
    await expectNoFile(member.page, url, 403);
    expect(await steps.readEmptyInbox(member.page)).toBe(0);
    const retained = await readFile(owner.page, url);
    expect(retained.status).toBe(200);
    expect(retained.bytes).toEqual(Array.from(attachment.buffer));

    await steps.deleteHistoryChat(owner.page);
    expect(await steps.readEmptyInbox(owner.page)).toBe(0);
    // The owner still has the grant. The attached file itself is now in the trash.
    await expectNoFile(owner.page, url, 404);
    expect(await chat.archived()).toEqual({
      chat: true,
      thread: true,
      messages: 2,
      attachments: 1,
    });
  } finally {
    await Promise.all([owner.page.close(), member.page.close()]).finally(
      chat.cleanup,
    );
  }
}, 900000);
