function editor(page) {
  return page.getByRole("region", { name: "Профиль", exact: true });
}

function accountMenu(page) {
  return page.getByRole("button", { name: /меню аккаунта/ });
}

function picker(page) {
  return editor(page).getByLabel("Выбрать аватар профиля");
}

function chooser(page) {
  return editor(page).getByText("Выбрать изображение", { exact: true });
}

function avatarRequest(request, method) {
  return (
    request.method() === method &&
    /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/avatar$/.test(
      new URL(request.url()).pathname,
    )
  );
}

export async function openProfileAvatarSection(page) {
  await page
    .getByRole("navigation", { name: "Настройки" })
    .getByRole("button", { name: "Профиль", exact: true })
    .click();
  await chooser(page).waitFor();
}

export async function countProfileAvatarImages(page) {
  await chooser(page).waitFor();
  await picker(page).waitFor({ state: "attached" });
  return editor(page).getByRole("img").count();
}

export async function uploadProfileAvatar(page, attachment) {
  const [fileChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    chooser(page).click(),
  ]);
  const [response] = await Promise.all([
    page.waitForResponse((response) =>
      avatarRequest(response.request(), "POST"),
    ),
    fileChooser.setFiles(attachment),
  ]);
  const message = editor(page).getByRole("status").filter({ hasText: /\S/ });
  await message.waitFor();
  const text = await message.innerText();
  return {
    status: response.status(),
    url: response.url(),
    saved: text === "Аватар сохранён",
    message: text,
  };
}

async function visibleAvatar(image) {
  await image.waitFor();
  const source = await image.evaluate(async (element) => {
    await element.decode();
    return element.currentSrc;
  });
  return { source, screenshot: await image.screenshot({ scale: "css" }) };
}

export async function readProfileAvatar(page) {
  return visibleAvatar(editor(page).getByRole("img"));
}

export async function readAccountAvatar(page) {
  return visibleAvatar(accountMenu(page).getByRole("img"));
}

export async function reloadWithPendingAvatar(page, url) {
  // Hold the real SDK read only long enough to inspect the loading view.
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  const hold = async (route) => {
    if (avatarRequest(route.request(), "GET")) await waiting;
    await route.fallback();
  };
  await page.route(url, hold);
  try {
    await Promise.all([
      page.waitForRequest(
        (request) => request.url() === url && avatarRequest(request, "GET"),
      ),
      page.reload({ waitUntil: "domcontentloaded" }),
    ]);
    const loading = editor(page).getByRole("status", {
      name: "Загрузка аватара",
    });
    await loading.waitFor();
    const pending = {
      loading: await loading.isVisible(),
      images: await editor(page).getByRole("img").count(),
      canChoose: await chooser(page).isVisible(),
    };
    const response = page.waitForResponse(
      (response) =>
        response.url() === url && avatarRequest(response.request(), "GET"),
    );
    release();
    return { ...pending, readStatus: (await response).status() };
  } finally {
    release();
    await page.unroute(url, hold);
  }
}

export async function readForeignAvatar(page, url) {
  // Read the same owner URL with the current visitor's real SDK credentials.
  const [ownRead] = await Promise.all([
    page.waitForResponse((response) =>
      avatarRequest(response.request(), "GET"),
    ),
    page.reload({ waitUntil: "domcontentloaded" }),
  ]);
  const authorization = (await ownRead.request().allHeaders()).authorization;
  if (!authorization) throw new Error("Missing visitor authorization");
  const foreign = await page.evaluate(
    async ({ url, authorization }) => {
      const response = await fetch(url, {
        headers: { authorization },
        credentials: "include",
        cache: "no-store",
      });
      const body = await response.text();
      return {
        status: response.status,
        data: Object.hasOwn(JSON.parse(body), "data"),
        body,
      };
    },
    { url, authorization },
  );
  return { ...foreign, ownStatus: ownRead.status(), ownUrl: ownRead.url() };
}
