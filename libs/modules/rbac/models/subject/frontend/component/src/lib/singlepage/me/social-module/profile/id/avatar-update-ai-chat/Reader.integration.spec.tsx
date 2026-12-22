/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 *
 * BDD Scenario: a signed-in owner opens profile settings on a streamed page (#240).
 * Given: another account has already received its avatar in server-rendered HTML.
 * When: the owner opens settings while their scoped avatar request is delayed.
 * Then: the shell shows the loading status before the response, and the completed
 * stream contains the owner's image without the other avatar or private headers.
 */
import { waitFor } from "@testing-library/dom";
import { PassThrough } from "node:stream";
import { setImmediate, clearImmediate } from "node:timers";
import { renderToPipeableStream } from "react-dom/server";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import {
  clientHost,
  serverHost,
  route,
  type IModel,
} from "@sps/rbac/models/subject/sdk/model";
import type { IResult } from "@sps/rbac/models/subject/sdk/server";
import type { IModel as ISocialModuleProfile } from "@sps/social/models/profile/sdk/model";

// Jest loads both halves of the Next.js registry in the same process.
jest.mock("server-only", () => ({}));
Object.assign(globalThis, { setImmediate, clearImmediate });

function account(slug: string, title: string) {
  const record = {
    createdAt: new Date(0),
    updatedAt: new Date(0),
    variant: "default",
    slug,
  };
  const subject = {
    ...record,
    id: crypto.randomUUID(),
  } satisfies IModel;
  const profile = {
    ...record,
    id: crypto.randomUUID(),
    title: { en: title },
    adminTitle: title,
    subtitle: {},
    description: {},
    metadata: {},
    className: null,
    allowedMcpServerIds: [],
  } satisfies ISocialModuleProfile;
  const file = {
    ...record,
    id: crypto.randomUUID(),
    file: `/file-storage/dynamic/${slug}.png`,
    alt: { en: title },
    title: { en: title },
    adminTitle: title,
    width: 80,
    height: 80,
    size: 1024,
    extension: "png",
    mimeType: "image/png",
    className: null,
    containerClassName: null,
    privateDigest: null,
    legacyOriginId: null,
  };
  const avatar = {
    file,
    relation: {
      id: crypto.randomUUID(),
      profileId: profile.id,
      fileStorageModuleFileId: file.id,
      variant: "avatar",
      orderIndex: 0,
      className: null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    },
    version: "a".repeat(64),
  } satisfies IResult["ISocialModuleProfileFindByIdAvatarFindResult"];
  const token = `${slug}-private-token`;
  const session = `${slug}-private-session`;
  return {
    subject,
    profile,
    avatar,
    privateValues: [token, session],
    headers: {
      Authorization: `Bearer ${token}`,
      Cookie: `session=${session}`,
      "Cache-Control": "no-store",
    },
  };
}

function renderAvatar(owner: ReturnType<typeof account>) {
  let html = "";
  const output = new PassThrough();
  output.setEncoding("utf8");
  const finished = new Promise<string>((resolve, reject) => {
    output.on("data", (chunk) => {
      html += chunk;
    });
    output.on("end", () => resolve(html));
    output.on("error", reject);
  });
  const stream = renderToPipeableStream(
    <html>
      <body>
        <Subject
          isServer
          variant="me-social-module-profile-id-avatar-update-ai-chat"
          language="en"
          data={owner.subject}
          profile={owner.profile}
          apiProps={{ options: { headers: owner.headers } }}
        />
      </body>
    </html>,
    {
      onShellReady: () => stream.pipe(output),
      onError: (error) => {
        output.destroy(error as Error);
      },
    },
  );
  return {
    get html() {
      return html;
    },
    finished,
    abort: () => stream.abort(),
  };
}

function readDocument(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}

function expectAvatar(html: string, owner: ReturnType<typeof account>) {
  const image = readDocument(html).querySelector("img");
  expect(image?.getAttribute("alt")).toBe(owner.profile.title.en);
  const source = new URL(image!.getAttribute("src")!, clientHost);
  expect(source.searchParams.get("url") ?? source.href).toBe(
    `${clientHost}/public${owner.avatar.file.file}`,
  );
}

it("streams the owner's loading status before the scoped avatar and keeps account data private", async () => {
  const other = account("other", "Other Account");
  const owner = account("owner", "Current Owner");
  const forbidden = [
    other.profile.title.en,
    other.avatar.file.file,
    encodeURIComponent(other.avatar.file.file),
    ...other.privateValues,
    ...owner.privateValues,
  ];
  const unexpected: string[] = [];
  let ownerRequestReceived = false;
  let releaseAvatar!: () => void;
  const avatarResponse = new Promise<void>((resolve) => {
    releaseAvatar = resolve;
  });
  function json(data: unknown) {
    return new Response(JSON.stringify({ data }));
  }
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const { origin, pathname } = new URL(String(input));
    const headers = new Headers(options?.headers);
    if (
      origin === new URL(serverHost).origin &&
      (options?.method ?? "GET") === "GET"
    ) {
      const actor = [other, owner].find(
        ({ headers: authorized }) =>
          headers.get("Authorization") === authorized.Authorization &&
          headers.get("Cookie") === authorized.Cookie,
      );
      if (actor) {
        const subjectPath = `${route}/${actor.subject.id}`;
        if (pathname === subjectPath) return json(actor.subject);
        if (
          pathname ===
          `${subjectPath}/social-module/profiles/${actor.profile.id}/avatar`
        ) {
          if (actor === owner) {
            ownerRequestReceived = true;
            await avatarResponse;
          }
          return json(actor.avatar);
        }
      }
    }
    unexpected.push(pathname);
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
    });
  });

  const otherStream = renderAvatar(other);
  let ownerStream: ReturnType<typeof renderAvatar> | undefined;
  try {
    const otherHtml = await otherStream.finished;
    expectAvatar(otherHtml, other);
    for (const value of other.privateValues)
      expect(otherHtml).not.toContain(value);
    ownerStream = renderAvatar(owner);
    await waitFor(() => {
      if (!ownerRequestReceived)
        throw new Error("Waiting for the owner's avatar request");
      const shell = readDocument(ownerStream!.html);
      expect(
        shell
          .querySelector('[role="status"][aria-label="Loading avatar"]')
          ?.getAttribute("aria-busy"),
      ).toBe("true");
    });

    const shell = readDocument(ownerStream.html);
    expect(shell.querySelector("img")).toBeNull();
    for (const value of forbidden)
      expect(ownerStream.html).not.toContain(value);
    expect(ownerStream.html).not.toContain(owner.avatar.file.file);
    expect(ownerStream.html).not.toContain(
      encodeURIComponent(owner.avatar.file.file),
    );

    releaseAvatar();
    const html = await ownerStream.finished;
    expectAvatar(html, owner);
    for (const value of forbidden) expect(html).not.toContain(value);
    expect(unexpected).toEqual([]);
  } finally {
    releaseAvatar();
    otherStream.abort();
    ownerStream?.abort();
    await Promise.allSettled([otherStream.finished, ownerStream?.finished]);
    jest.restoreAllMocks();
  }
});
