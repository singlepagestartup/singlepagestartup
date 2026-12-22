/**
 * BDD Scenario: сохранение аватара личного профиля (#240, 0778-01).
 * Given: новый пользователь зарегистрировал аккаунт без аватара.
 * When: он выбирает PNG в настройках профиля, обновляет страницу и входит в другом браузере.
 * Then: в профиле и меню видно выбранное изображение; при новом чтении отображается загрузка.
 *       Другой аккаунт видит свой пустой профиль и получает отказ на запрос аватара владельца.
 */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
import { cleanAvatar } from "./cleanup";
import { register } from "./registration.mjs";
import { session } from "./session.mjs";
import { steps } from "./steps.mjs";

async function createAvatar() {
  const colors = [
    [235, 72, 32],
    [15, 98, 212],
    [36, 164, 83],
    [...randomBytes(3)],
  ];
  const size = 64;
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const quadrant =
        Math.floor(y / (size / 2)) * 2 + Math.floor(x / (size / 2));
      pixels.set(colors[quadrant], (y * size + x) * 3);
    }
  }
  const buffer = await sharp(pixels, {
    raw: { width: size, height: size, channels: 3 },
  })
    .png()
    .toBuffer();
  return {
    colors,
    attachment: {
      name: `avatar-${randomUUID()}.png`,
      mimeType: "image/png",
      buffer,
    },
  };
}

async function checkAvatar(observed, colors, checkpoint) {
  assert.ok(observed.source, `${checkpoint}: missing image source`);
  // Sample the painted image inside each quadrant, away from rounded corners.
  const { data, info } = await sharp(observed.screenshot)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const actual = [];
  for (const y of [0.25, 0.75]) {
    for (const x of [0.25, 0.75]) {
      const offset =
        (Math.floor(y * info.height) * info.width +
          Math.floor(x * info.width)) *
        info.channels;
      actual.push([...data.subarray(offset, offset + 3)]);
    }
  }
  assert.deepEqual(actual, colors, `${checkpoint}: displayed avatar pixels`);
}

export async function profileAvatar(visitors) {
  const account = visitors.account();
  const owner = await visitors.arrive();
  await register(owner.page, visitors.servers, account);
  assert.equal(await session(owner.page, true), owner.id);
  await steps.openAccountSettings(owner.page);
  await steps.openProfileAvatarSection(owner.page);
  assert.equal(await steps.countProfileAvatarImages(owner.page), 0);

  const { colors, attachment } = await createAvatar();
  try {
    const upload = await steps.uploadProfileAvatar(owner.page, attachment);
    assert.equal(upload.status, 200);
    assert.equal(upload.saved, true, upload.message);
    assert.equal(new URL(upload.url).origin, visitors.servers.api);
    assert.ok(
      new URL(upload.url).pathname.startsWith(
        `/api/rbac/subjects/${owner.id}/social-module/profiles/`,
      ),
    );
    const profile = await steps.readProfileAvatar(owner.page);
    await checkAvatar(profile, colors, "profile after upload");
    await checkAvatar(
      await steps.readAccountAvatar(owner.page),
      colors,
      "menu after upload",
    );

    assert.deepEqual(
      await steps.reloadWithPendingAvatar(owner.page, upload.url),
      {
        loading: true,
        images: 0,
        canChoose: false,
        readStatus: 200,
      },
    );
    await checkAvatar(
      await steps.readProfileAvatar(owner.page),
      colors,
      "profile after reload",
    );
    await owner.page.context().close();

    const returning = await visitors.arrive();
    assert.notEqual(returning.id, owner.id);
    assert.equal(await steps.signInFromStore(returning.page, account), 201);
    assert.equal(await session(returning.page, true), owner.id);
    await checkAvatar(
      await steps.readAccountAvatar(returning.page),
      colors,
      "menu after sign-in",
    );
    await steps.openAccountSettings(returning.page);
    await steps.openProfileAvatarSection(returning.page);
    await checkAvatar(
      await steps.readProfileAvatar(returning.page),
      colors,
      "profile after sign-in",
    );
    await returning.page.context().close();

    const stranger = await visitors.arrive();
    assert.notEqual(stranger.id, owner.id);
    await register(stranger.page, visitors.servers, visitors.account());
    assert.equal(await session(stranger.page, true), stranger.id);
    await steps.openAccountSettings(stranger.page);
    await steps.openProfileAvatarSection(stranger.page);
    assert.equal(await steps.countProfileAvatarImages(stranger.page), 0);
    const foreign = await steps.readForeignAvatar(stranger.page, upload.url);
    assert.equal(foreign.ownStatus, 200);
    assert.equal(new URL(foreign.ownUrl).origin, visitors.servers.api);
    assert.ok(
      new URL(foreign.ownUrl).pathname.startsWith(
        `/api/rbac/subjects/${stranger.id}/social-module/profiles/`,
      ),
    );
    assert.ok(
      [401, 403, 404].includes(foreign.status),
      `Foreign avatar returned ${foreign.status}`,
    );
    assert.equal(foreign.data, false);
    assert.equal(foreign.body.includes(attachment.name), false);
    assert.equal(
      foreign.body.includes(new URL(profile.source).pathname),
      false,
    );
  } finally {
    await cleanAvatar(owner.id, attachment.name, visitors.servers.api);
  }
}
