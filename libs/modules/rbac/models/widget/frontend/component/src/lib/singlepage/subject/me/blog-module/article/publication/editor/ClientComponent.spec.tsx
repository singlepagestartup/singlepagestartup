/** @jest-environment jsdom */
/**
 * BDD Suite: Publication editor.
 * Given: a draft with public text, protected sections and attachments.
 * When: the author selects access products, edits sections or retries a save.
 * Then: the editor preserves the draft and keeps protected material out of public article data.
 */
import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationDetail } from "@sps/rbac/models/subject/sdk/model";

import { ClientComponent } from "./ClientComponent";

const mockReplace = jest.fn();
const profileId = "522f3c45-1e1e-4d38-acad-872f8abe7c9c";
const articleId = "aac22def-781e-4162-9aba-39a2323fb6f5";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children }: { children: (props: object) => unknown }) =>
    children({ authenticated: true, data: { id: "subject" } }),
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  privateMediaPath: jest.requireActual(
    "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/private-media",
  ).privateMediaPath,
  api: {
    publicationWorkspace: jest.fn(),
    publicationProducts: jest.fn(),
    createPublication: jest.fn(),
    updatePublication: jest.fn(),
    savePublicationWidget: jest.fn(),
    uploadPublicationFile: jest.fn(),
  },
}));

jest.mock("@sps/shared-ui-shadcn/tiptap", () => ({
  PhotoCarousel: jest.requireActual("@sps/shared-ui-shadcn/tiptap")
    .PhotoCarousel,
  TipTapEditor: ({
    label,
    disabled,
    value,
    blockMenu,
    blockActions,
    onValueChange,
  }: {
    label: string;
    disabled: boolean;
    value: string;
    blockMenu?: boolean | "custom";
    blockActions?: { label: string; id: string; onSelect: () => void }[];
    onValueChange: (value: string, empty: boolean) => void;
  }) => (
    <>
      {blockMenu &&
        blockActions?.map((action) => (
          <button key={action.id} type="button" onClick={action.onSelect}>
            {"Insert " + action.label}
          </button>
        ))}
      <textarea
        aria-label={label}
        disabled={disabled}
        value={
          value
            ? JSON.parse(value)
                .content?.flatMap(
                  (node: { content?: { text?: string }[] }) =>
                    node.content?.map((text) => text.text) ?? [],
                )
                .join("")
            : ""
        }
        onChange={(event) => {
          const value = event.currentTarget.value;
          onValueChange(
            JSON.stringify({
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text: value }] },
              ],
            }),
            !value,
          );
        }}
      />
    </>
  ),
}));

jest.mock("./PublicationPreview", () => ({
  PublicationPreview: () => <article data-testid="publication-preview" />,
}));
jest.mock("./DraftFile", () => ({
  DraftFile: ({ id, saved, selected }: any) => (
    <span>
      {saved.find((f: any) => f.id === id)?.name ??
        selected.find((f: any) => f.id === id)?.file.name}
    </span>
  ),
}));

const publication: IPublicationDetail = {
  id: articleId,
  title: { en: "Test publication", ru: "" },
  slug: "test-publication",
  subtitle: { en: "", ru: "" },
  description: { en: "", ru: "" },
  visibility: "private",
  productIds: [],
  productId: null,
  updatedAt: "2026-12-14T00:00:00.000Z",
  privateWidgets: [],
  privateFiles: [],
};

beforeAll(() => {
  URL.createObjectURL = jest.fn(() => "blob:http://localhost/photo");
  URL.revokeObjectURL = jest.fn();
  HTMLElement.prototype.scrollIntoView = jest.fn();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author", ru: "" } }],
      articles: [],
      article: null,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest
    .mocked(subjectApi.publicationProducts)
    .mockReturnValue({} as ReturnType<typeof subjectApi.publicationProducts>);
});

it("previews saved private videos through the authorized stream without a download action", () => {
  const file = {
    id: "72b31919-637c-4a46-824c-c9f0873201d5",
    orderIndex: 0,
    name: "lesson.webm",
    mimeType: "video/webm",
  };
  const { DraftFile } = jest.requireActual("./DraftFile");
  render(<DraftFile language="en" id={file.id} saved={[file]} selected={[]} />);
  const video = screen.getByLabelText(file.name, { selector: "video" });
  expect(video).toHaveAttribute("src", `/api/private-media/files/${file.id}`);
  expect(video).toHaveAttribute("controlslist", "nodownload");
  expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
});

it("keeps the protected body out of public article data and retries an interrupted attachment before saving the text", async () => {
  const savedFile = {
    purpose: "download" as const,
    id: "72b31919-637c-4a46-824c-c9f0873201d5",
    orderIndex: 0,
    name: "notes.txt",
    mimeType: "text/plain",
  };
  const savedAppendix = {
    purpose: "download" as const,
    id: "61da37b8-2fa5-41b8-9ac2-0e61eab2ae59",
    orderIndex: 1,
    name: "appendix.txt",
    mimeType: "text/plain",
  };
  let savedArticle = publication;
  jest
    .mocked(subjectApi.createPublication)
    .mockImplementation(async ({ data }) => {
      savedArticle = {
        ...publication,
        description: { ...publication.description, ...data.description },
      };
      return savedArticle;
    });
  jest
    .mocked(subjectApi.savePublicationWidget)
    .mockImplementation(async ({ data }) => {
      savedArticle = {
        ...savedArticle,
        privateWidgets: [
          ...savedArticle.privateWidgets,
          {
            placementId: crypto.randomUUID(),
            material: data.material ?? undefined,
            orderIndex: data.orderIndex,
            title: { en: data.title.en ?? "", ru: data.title.ru ?? "" },
            description: {
              en: data.description.en ?? "",
              ru: data.description.ru ?? "",
            },
          },
        ],
      };
      return savedArticle;
    });
  jest
    .mocked(subjectApi.uploadPublicationFile)
    .mockImplementationOnce(async () => {
      savedArticle = { ...savedArticle, privateFiles: [savedFile] };
      return savedArticle;
    })
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockImplementationOnce(async () => {
      savedArticle = {
        ...savedArticle,
        privateFiles: [savedFile, savedAppendix],
      };
      return savedArticle;
    });

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "Test publication" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Article body" }), {
    target: { value: "Public opening" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Insert Text" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Text 2" }), {
    target: { value: "Protected contents" },
  });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Restrict block 2" }));
  const file = new File(["notes"], "notes.txt", { type: "text/plain" });
  const appendix = new File(["more"], "appendix.txt", { type: "text/plain" });
  for (const input of [file, appendix]) {
    await user.click(screen.getByRole("button", { name: "Add section" }));
    await user.click(screen.getByRole("button", { name: "Downloadable file" }));
    await user.upload(screen.getByLabelText("Select block file"), input);
  }
  expect(screen.getByText("notes.txt")).toBeVisible();
  expect(screen.getByText("appendix.txt")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The public section was saved.",
  );
  const create = jest.mocked(subjectApi.createPublication);
  expect(savedArticle.description.en).toContain("Public opening");
  expect(JSON.stringify(create.mock.calls[0]?.[0].data)).not.toContain(
    "Protected contents",
  );
  expect(savedArticle.privateWidgets).toEqual([]);
  expect(screen.getByText("notes.txt")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: /Remove from upload.*notes.txt/ }),
  ).toBeNull();
  expect(screen.getByText("appendix.txt")).toBeVisible();
  expect(subjectApi.savePublicationWidget).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  expect(await screen.findByText("Changes saved.")).toBeVisible();
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      "/en/rbac/subjects/publications/" + profileId + "/edit/" + articleId,
    ),
  );
  expect(create.mock.calls.map(([request]) => request)).toEqual([
    expect.objectContaining({
      id: "subject",
      socialModuleProfileId: profileId,
      data: expect.objectContaining({ visibility: "private", productIds: [] }),
    }),
  ]);
  const writes = jest
    .mocked(subjectApi.savePublicationWidget)
    .mock.calls.map(([request]) => request.data);
  expect(writes[0].description.en).toContain("Protected contents");
  expect(
    writes
      .slice(1)
      .map((widget) => widget.material?.items[0].fileStorageModuleFileId),
  ).toEqual([savedFile.id, savedAppendix.id]);
  expect(JSON.stringify(create.mock.calls[0][0])).not.toContain("notes.txt");
  expect(JSON.stringify(create.mock.calls[0][0])).not.toContain("appendix.txt");
  expect(
    jest
      .mocked(subjectApi.uploadPublicationFile)
      .mock.calls.map(([request]) => ({
        articleId: request.articleId,
        name: request.data.file.name,
        orderIndex: request.data.orderIndex,
      })),
  ).toEqual([
    { articleId, name: file.name, orderIndex: 0 },
    { articleId, name: appendix.name, orderIndex: 1 },
    { articleId, name: appendix.name, orderIndex: 1 },
  ]);
  expect(screen.getByText("notes.txt")).toBeVisible();
  expect(screen.getByText("appendix.txt")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: /Remove from upload.*appendix.txt/ }),
  ).toBeNull();
});

it("requires closed material before publishing a paid article", async () => {
  const productId = "2b6d59d5-f821-4aeb-98b2-ceedb48610b6";
  jest.mocked(subjectApi.publicationProducts).mockReturnValue({
    data: {
      products: [{ productId, title: { en: "Series pass" }, type: "one_off" }],
      stores: [],
      currencies: [],
    },
  } as unknown as ReturnType<typeof subjectApi.publicationProducts>);
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: /Paid blocks/ }));
  fireEvent.click(screen.getByRole("button", { name: "Choose products" }));
  const product = screen.getByRole("option", { name: /^Series pass/ });
  fireEvent.click(product);
  expect(product).toHaveAttribute("aria-checked", "true");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Search products" }), {
    key: "Escape",
  });
  expect(
    screen.getByRole("button", { name: /Remove.*Series pass/ }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Create product" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Use the lock on the right to restrict at least one block.",
  );
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
});

it("filters access products in Russian and supports keyboard selection and removal", async () => {
  const user = userEvent.setup();
  jest.mocked(subjectApi.publicationProducts).mockReturnValue({
    data: {
      products: [
        {
          productId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b6",
          slug: "editing-guide",
          title: { en: "Editing guide", ru: "Руководство по редактуре" },
          type: "one_off",
        },
        {
          productId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b7",
          slug: "studio-pass",
          title: { en: "Studio subscription", ru: "Абонемент студии" },
          type: "subscription",
        },
      ],
    },
  } as unknown as ReturnType<typeof subjectApi.publicationProducts>);
  render(<ClientComponent language="ru" socialModuleProfileId={profileId} />);

  const access = screen.getByRole("button", { name: "Доступ к статье" });
  await user.click(access);
  const panel = screen.getByRole("dialog", { name: "Доступ к статье" });
  expect(panel.closest("form")).toBeNull();
  expect(access).toHaveAccessibleDescription("Открытая статья");
  await user.click(screen.getByRole("radio", { name: /Платные блоки/ }));
  const trigger = screen.getByRole("button", { name: "Выбрать продукты" });
  trigger.focus();
  await user.keyboard("{Enter}");
  const search = screen.getByRole("combobox", { name: "Поиск продуктов" });
  expect(search).toHaveFocus();
  await user.type(search, "нет номера");
  expect(await screen.findByText("Ничего не найдено.")).toBeVisible();
  await user.clear(search);
  await user.type(search, "РЕДАКТУРЕ");

  const product = await screen.findByRole("option", {
    name: /^Руководство по редактуре/,
  });
  expect(screen.queryByRole("option", { name: /Абонемент студии/ })).toBeNull();
  await user.keyboard("{ArrowDown}{Enter}");
  expect(product).toHaveAttribute("aria-checked", "true");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());

  expect(panel).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(access).toHaveFocus());
  expect(access).toHaveAttribute("aria-expanded", "false");
  expect(access).toHaveAccessibleDescription("Платные блоки");
  await user.click(access);
  expect(screen.getByText("Выбрано 1")).toBeVisible();
  act(() => screen.getByRole("button", { name: "Выбрать продукты" }).focus());
  const remove = screen.getByRole("button", {
    name: /Убрать.*Руководство по редактуре/,
  });
  expect(remove).toBeVisible();
  await user.tab();
  expect(remove).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(remove).not.toBeInTheDocument();
  expect(screen.getByText("Выбрано 0")).toBeVisible();
});

it("loads saved protected titles and edits their text without requiring the title again", async () => {
  const placementId = "2b6d59d5-f821-4aeb-98b2-ceedb48610b6";
  const rich = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Existing content" }],
      },
    ],
  });
  const old = {
    ...publication,
    description: { en: rich, ru: "" },
    privateWidgets: [
      {
        placementId,
        orderIndex: 0,
        title: { en: "Saved heading", ru: "" },
        description: { en: rich, ru: "" },
      },
    ],
  };
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author", ru: "" } }],
      articles: [old],
      article: old,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest.mocked(subjectApi.updatePublication).mockResolvedValue(old);
  jest.mocked(subjectApi.savePublicationWidget).mockResolvedValue(old);
  render(
    <ClientComponent
      language="ru"
      socialModuleProfileId={profileId}
      blogModuleArticleId={articleId}
    />,
  );

  expect(
    screen.getByRole("tab", { name: "Английский", selected: true }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Доступ к статье" }));
  expect(screen.getByRole("radio", { name: "Открытая статья" })).toBeDisabled();
  const heading = screen.getByRole("textbox", { name: "Заголовок раздела" });
  expect(heading).toHaveValue("Saved heading");
  const section = heading.closest(
    '[data-module="blog"][data-relation="articles-to-website-builder-module-widgets"]',
  );
  expect(section).toHaveAttribute("data-id", placementId);
  expect(
    section?.closest('[data-module="blog"][data-model="article"]'),
  ).toHaveAttribute("data-id", articleId);
  fireEvent.change(screen.getByRole("textbox", { name: "Текст 2" }), {
    target: { value: "Updated protected content" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));

  await waitFor(() =>
    expect(subjectApi.savePublicationWidget).toHaveBeenCalledWith(
      expect.objectContaining({
        articleId,
        data: expect.objectContaining({
          placementId,
          title: { en: "Saved heading" },
          description: {
            en: expect.stringContaining("Updated protected content"),
          },
        }),
      }),
    ),
  );
});

function renderSavedEditor(
  options: {
    title?: string;
    material?: IPublicationDetail["privateWidgets"][number]["material"];
  } = {},
) {
  const rich = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Section" }] },
    ],
  });
  const videoId = "72b31919-637c-4a46-824c-c9f0873201d5";
  const firstPlacement = "2b6d59d5-f821-4aeb-98b2-ceedb48610b6";
  const secondPlacement = "8e18b55c-146a-4f07-841d-461b62f284af";
  const savedArticle: IPublicationDetail = {
    ...publication,
    visibility: "private",
    description: { en: rich, ru: "" },
    productIds: [],
    privateWidgets: [
      {
        placementId: firstPlacement,
        orderIndex: 0,
        title: { en: options.title ?? "", ru: "" },
        description: { en: "", ru: "" },
        material: options.material ?? {
          kind: "media",
          items: [
            {
              relationId: "99588c7a-0d39-4438-b667-ab20cbb3ef00",
              fileStorageModuleFileId: videoId,
            },
          ],
        },
      },
      {
        placementId: secondPlacement,
        orderIndex: 1,
        title: { en: "", ru: "" },
        description: { en: rich, ru: "" },
      },
    ],
    privateFiles: [
      {
        id: videoId,
        orderIndex: 0,
        name: "section.mp4",
        mimeType: "video/mp4",
        purpose: "material",
      },
      {
        id: "c2d76368-9b3c-47de-be68-c08208b732cc",
        orderIndex: 1,
        name: "notes.pdf",
        mimeType: "application/pdf",
      },
    ],
  };
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Editor", ru: "" } }],
      articles: [savedArticle],
      article: savedArticle,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest.mocked(subjectApi.updatePublication).mockResolvedValue(savedArticle);
  jest.mocked(subjectApi.savePublicationWidget).mockResolvedValue(savedArticle);
  render(
    <ClientComponent
      language="en"
      socialModuleProfileId={profileId}
      blogModuleArticleId={articleId}
    />,
  );
  return { savedArticle, firstPlacement, secondPlacement };
}

it("uploads only the final selection to the existing media block", async () => {
  const user = userEvent.setup();
  const { savedArticle, firstPlacement } = renderSavedEditor();
  const newId = "207b7aa1-1b3d-474d-a249-33cfcf1c96e3";
  const replacement = new File(["new video"], "final.mp4", {
    type: "video/mp4",
  });
  const upload = jest
    .mocked(subjectApi.uploadPublicationFile)
    .mockResolvedValue({
      ...savedArticle,
      privateFiles: [
        ...savedArticle.privateFiles,
        {
          id: newId,
          name: replacement.name,
          mimeType: replacement.type,
          orderIndex: 2,
          purpose: "material",
        },
      ],
    });
  await user.upload(
    screen.getByLabelText("Replace file"),
    new File(["first"], "discard.mp4", { type: "video/mp4" }),
  );
  await user.click(
    screen.getByRole("button", { name: "Remove file from block" }),
  );
  await user.upload(screen.getByLabelText("Upload file"), replacement);
  expect(screen.queryByText("discard.mp4")).toBeNull();
  expect(screen.getAllByText("final.mp4")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Changes saved.");
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload.mock.calls[0][0].data).toEqual({
    file: replacement,
    purpose: "material",
    orderIndex: 2,
  });
  expect(
    jest.mocked(subjectApi.savePublicationWidget).mock.calls[0][0].data,
  ).toMatchObject({
    placementId: firstPlacement,
    material: { kind: "media", items: [{ fileStorageModuleFileId: newId }] },
  });
});

it("removes a cleared media-only section without uploading or replacing other files", async () => {
  const { firstPlacement } = renderSavedEditor();
  fireEvent.click(
    screen.getByRole("button", { name: "Remove file from block" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Changes saved.");
  expect(
    jest.mocked(subjectApi.updatePublication).mock.calls[0][0].data
      .removedPlacementIds,
  ).toEqual([firstPlacement]);
  expect(subjectApi.uploadPublicationFile).not.toHaveBeenCalled();
  expect(subjectApi.savePublicationWidget).not.toHaveBeenCalled();
  expect(document.body).toHaveTextContent("notes.pdf");
});

it("requires unavailable legacy products to be removed before saving several access products", async () => {
  const firstProduct = "2b6d59d5-f821-4aeb-98b2-ceedb48610b6";
  const secondProduct = "2b6d59d5-f821-4aeb-98b2-ceedb48610b7";
  const staleProduct = "2b6d59d5-f821-4aeb-98b2-ceedb48610b8";
  const rich = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Existing content" }],
      },
    ],
  });
  const { productIds: _productIds, ...legacy } = publication;
  const old = {
    ...legacy,
    description: { en: rich, ru: "" },
    productId: staleProduct,
    privateWidgets: [
      {
        orderIndex: 0,
        title: { en: "Saved heading", ru: "" },
        description: { en: rich, ru: "" },
        placementId: articleId,
      },
    ],
  };
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author" } }],
      articles: [old],
      article: old,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest.mocked(subjectApi.publicationProducts).mockReturnValue({
    data: {
      products: [
        {
          productId: firstProduct,
          title: { en: "Series pass" },
          type: "one_off",
        },
        {
          productId: secondProduct,
          title: { en: "Studio subscription" },
          type: "subscription",
        },
      ],
      stores: [],
      currencies: [],
    },
  } as unknown as ReturnType<typeof subjectApi.publicationProducts>);
  const update = jest.mocked(subjectApi.updatePublication).mockResolvedValue({
    ...old,
    productIds: [firstProduct, secondProduct],
    productId: null,
  });
  render(
    <ClientComponent
      language="en"
      socialModuleProfileId={profileId}
      blogModuleArticleId={articleId}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  expect(screen.getByRole("radio", { name: "Paid blocks" })).toBeChecked();
  const removeUnavailable = screen.getByRole("button", {
    name: /Remove.*Unavailable product/,
  });
  expect(removeUnavailable).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Choose products" }));
  fireEvent.click(screen.getByRole("option", { name: /^Series pass/ }));
  fireEvent.click(screen.getByRole("option", { name: /^Studio subscription/ }));
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Search products" }), {
    key: "Escape",
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(update).not.toHaveBeenCalled();

  fireEvent.click(removeUnavailable);
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productIds: [firstProduct, secondProduct],
        }),
      }),
    ),
  );
});

it("points to the failing field in Russian and accepts the corrected single-language draft", async () => {
  jest
    .mocked(subjectApi.createPublication)
    .mockResolvedValue({ ...publication, visibility: "public" });
  render(<ClientComponent language="ru" socialModuleProfileId={profileId} />);
  const submit = screen.getByRole("button", { name: "Опубликовать статью" });
  fireEvent.change(screen.getByRole("textbox", { name: "Заголовок" }), {
    target: { value: "Новости" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Текст статьи" }), {
    target: { value: "Новый текст" },
  });
  const summary = screen.getByRole("textbox", { name: "Краткое описание" });
  fireEvent.change(summary, { target: { value: "А".repeat(501) } });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Краткое описание. Сократите описание до 500 символов.",
  );
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
  fireEvent.change(summary, { target: { value: "Небольшое описание" } });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(subjectApi.createPublication).toHaveBeenCalledTimes(1),
  );
  expect(
    jest.mocked(subjectApi.createPublication).mock.calls[0][0].data,
  ).toMatchObject({
    title: { ru: "Новости" },
    productIds: [],
    visibility: "public",
  });
  expect(
    jest.mocked(subjectApi.createPublication).mock.calls[0][0].data.title,
  ).not.toHaveProperty("en");
});

it("drops empty sections immediately and restores typed ones without changing their neighbours", () => {
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: "Private blocks" }));
  function addText() {
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
  }
  addText();
  const fields = () =>
    screen.getAllByRole("textbox", { name: /^(Article body|Text [0-9]+)/ });
  fireEvent.change(fields()[0], { target: { value: "First" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove section 2" }));
  expect(fields()).toHaveLength(1);
  expect(fields()[0]).toHaveValue("First");
  addText();
  fireEvent.change(fields()[1], { target: { value: "Second" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove section 1" }));
  expect(fields()[0]).toHaveValue("Second");
  fireEvent.click(screen.getByRole("button", { name: "Restore section 1" }));
  expect(fields()[0]).toHaveValue("First");
  expect(fields()[1]).toHaveValue("Second");
  expect(subjectApi.updatePublication).not.toHaveBeenCalled();
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
});

it("removes only the requested saved placement, even on a retry", async () => {
  const rich = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Protected" }] },
    ],
  });
  const first = {
    orderIndex: 2,
    placementId: "8e18b55c-146a-4f07-841d-461b62f284af",
    title: { en: "First", ru: "" },
    description: { en: rich, ru: "" },
  };
  const last = {
    ...first,
    orderIndex: 9,
    placementId: "44da4830-3200-4611-a744-884b82940b72",
    title: { en: "Last", ru: "" },
  };
  const old = {
    ...publication,
    description: { en: rich, ru: "" },
    privateWidgets: [first, last],
  };
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Writer" } }],
      articles: [old],
      article: old,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest
    .mocked(subjectApi.updatePublication)
    .mockRejectedValueOnce(new Error("lost response"))
    .mockResolvedValue({ ...old, privateWidgets: [last] });
  render(
    <ClientComponent
      language="en"
      socialModuleProfileId={profileId}
      blogModuleArticleId={articleId}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove section 2" }));
  expect(subjectApi.updatePublication).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  expect(screen.getByRole("radio", { name: "Public article" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Section title" })).toHaveValue(
    "Last",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Changes saved.");
  expect(subjectApi.updatePublication).toHaveBeenCalledTimes(2);
  for (const [request] of jest.mocked(subjectApi.updatePublication).mock
    .calls) {
    expect(request.data.removedPlacementIds).toEqual([first.placementId]);
    expect(request.data.visibility).toBe("private");
  }
  expect(subjectApi.savePublicationWidget).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: /Restore section/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Section title" })).toHaveValue(
    "Last",
  );
});

it("uploads a slide file before saving and retries with the permanent file ID", async () => {
  const user = userEvent.setup();
  const fileId = "72b31919-637c-4a46-824c-c9f0873201d5";
  const withFile = {
    ...publication,
    privateFiles: [
      {
        id: fileId,
        orderIndex: 0,
        name: "slide.png",
        mimeType: "image/png",
      },
    ],
  };
  const upload = jest
    .mocked(subjectApi.uploadPublicationFile)
    .mockResolvedValue(withFile);
  const save = jest
    .mocked(subjectApi.savePublicationWidget)
    .mockRejectedValueOnce(new Error("lost widget response"))
    .mockImplementationOnce(async ({ data }) => ({
      ...withFile,
      privateWidgets: [
        {
          placementId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b6",
          orderIndex: data.orderIndex,
          title: { en: "", ru: "" },
          description: { en: "", ru: "" },
          material: data.material ?? undefined,
        },
      ],
    }));
  const create = jest
    .mocked(subjectApi.createPublication)
    .mockResolvedValue(publication);

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "A private slide" },
  });
  await user.click(screen.getByRole("button", { name: "Article access" }));
  await user.click(screen.getByRole("radio", { name: "Private blocks" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Article body" }), {
    target: { value: "Public opening" },
  });
  await user.click(
    screen.getByRole("button", { name: "Insert Photo carousel" }),
  );
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
  const file = new File(["synthetic contents"], "slide.png", {
    type: "image/png",
  });
  await user.upload(screen.getByLabelText("Select block file"), file);
  await user.click(screen.getByRole("button", { name: "Restrict block 2" }));
  expect(screen.queryByRole("textbox", { name: "Item title" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Publish article" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The public section was saved.",
  );
  const interruptedRequest = save.mock.calls[0][0];
  expect(interruptedRequest).toEqual(
    expect.objectContaining({
      articleId,
      data: expect.objectContaining({
        title: {},
        description: {},
        material: {
          kind: "slider",
          items: [{ fileStorageModuleFileId: fileId }],
        },
      }),
    }),
  );
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Changes saved.")).toBeVisible();
  expect(create.mock.calls.map(([request]) => request)).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({
        title: { en: "A private slide" },
        description: { en: expect.stringContaining("Public opening") },
        visibility: "private",
      }),
    }),
  ]);
  expect(JSON.stringify(create.mock.calls[0][0].data)).not.toContain(fileId);
  expect(upload.mock.calls.map(([request]) => request)).toEqual([
    expect.objectContaining({
      articleId,
      data: { file, orderIndex: 0, purpose: "material" },
    }),
  ]);
  expect(save.mock.calls.map(([request]) => request)).toEqual([
    interruptedRequest,
    interruptedRequest,
  ]);
  expect(mockReplace).toHaveBeenCalledWith(
    "/en/rbac/subjects/publications/" + profileId + "/edit/" + articleId,
  );
});

it("chooses one block per action, rejects mixed carousel uploads and keeps the draft on cancel", async () => {
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: "Private blocks" }));
  const photo = new File(["photo"], "one.png", { type: "image/png" });
  const video = new File(["video"], "two.mp4", { type: "video/mp4" });
  const choose = (label: string, files: File[]) => {
    fireEvent.click(screen.getByRole("button", { name: "Insert " + label }));
    fireEvent.change(screen.getByLabelText("Select block file"), {
      target: { files },
    });
  };
  choose("Photo", []);
  expect(screen.getByRole("textbox", { name: "Article body" })).toBeVisible();
  choose("Video", [photo]);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Choose an MP4 or WebM video.",
  );
  choose("Photo carousel", [photo, video]);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Choose a JPG, PNG or WebP photo.",
  );
  choose("Photo carousel", [
    photo,
    new File(["second"], "two.jpg", { type: "image/jpeg" }),
  ]);
  expect(screen.getByText("1 / 2")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
  expect(screen.getByText("2 / 2")).toBeVisible();
  expect(
    screen.queryByRole("textbox", {
      name: /Section title|Article continuation|Item title|Item text|Link URL/,
    }),
  ).toBeNull();
  expect(screen.queryByRole("button", { name: "Add button" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Add section" }));
  fireEvent.click(screen.getByRole("button", { name: "Divider" }));
  expect(screen.getByRole("separator")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Move section up 2" }));
  expect(screen.getByRole("group", { name: "Divider 1" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Photo carousel 2" })).toBeVisible();
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
});

it("publishes only photos still in the article and retries with the same draft identity", async () => {
  const saved = {
    ...publication,
    visibility: "public" as const,
    description: {
      ...publication.description,
      en: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "image",
            attrs: {
              src:
                "/public/file-storage/dynamic/publication-images/" +
                articleId +
                ".webp",
              alt: "",
            },
          },
        ],
      }),
    },
  };
  jest
    .mocked(subjectApi.createPublication)
    .mockRejectedValueOnce(new Error("Lost response"))
    .mockResolvedValueOnce(saved);
  jest.mocked(subjectApi.updatePublication).mockResolvedValueOnce(saved);
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "A photo essay" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Insert Photo" }));
  const picker = screen.getByLabelText("Select block file");
  const original = new File(["removed"], "removed.png", { type: "image/png" });
  const replacement = new File(["retained"], "retained.png", {
    type: "image/png",
  });
  fireEvent.change(picker, { target: { files: [original] } });
  fireEvent.change(screen.getByLabelText("Replace file"), {
    target: { files: [replacement] },
  });
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));
  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  const first = jest.mocked(subjectApi.createPublication).mock.calls[0][0];
  expect(first.data.requestId).toEqual(expect.stringMatching(/\S/));
  expect(first.inlineImages).toHaveLength(1);
  expect(first.inlineImages?.[0].file).toBe(replacement);
  expect(JSON.parse(first.data.description.en ?? "")).toEqual({
    type: "doc",
    content: [
      {
        type: "image",
        attrs: { src: "draft:" + first.inlineImages?.[0].id, alt: "" },
      },
    ],
  });
  expect(JSON.stringify(first.data)).not.toContain("blob:");
  fireEvent.click(retry);
  expect(await screen.findByText("Changes saved.")).toBeVisible();
  expect(screen.queryByText("removed.png")).toBeNull();
  expect(mockReplace).toHaveBeenCalledWith(
    "/en/rbac/subjects/publications/" + profileId + "/edit/" + articleId,
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Changes saved.")).toBeVisible();
  expect(jest.mocked(subjectApi.createPublication).mock.calls).toEqual([
    [first],
    [first],
  ]);
  expect(subjectApi.uploadPublicationFile).not.toHaveBeenCalled();
  const update = jest.mocked(subjectApi.updatePublication).mock.calls[0][0];
  expect(update.articleId).toEqual(articleId);
  expect(update.inlineImages).toBeUndefined();
  expect(update.data.description.en).toEqual(saved.description.en);
});

it("sends a public photo and a locked photo to their respective storage operations", async () => {
  const user = userEvent.setup();
  const publicPhoto = new File(["public photo"], "public.png", {
    type: "image/png",
  });
  const protectedPhoto = new File(["protected photo"], "protected.png", {
    type: "image/png",
  });
  const fileId = "72b31919-637c-4a46-824c-c9f0873201d5";
  const withFile = {
    ...publication,
    privateFiles: [
      {
        id: fileId,
        orderIndex: 0,
        name: protectedPhoto.name,
        mimeType: protectedPhoto.type,
      },
    ],
  };
  jest.mocked(subjectApi.createPublication).mockResolvedValue(publication);
  jest.mocked(subjectApi.uploadPublicationFile).mockResolvedValue(withFile);
  jest
    .mocked(subjectApi.savePublicationWidget)
    .mockImplementation(async ({ data }) => ({
      ...withFile,
      privateWidgets: [
        {
          placementId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b6",
          orderIndex: data.orderIndex,
          title: { en: "", ru: "" },
          description: { en: "", ru: "" },
          material: data.material ?? undefined,
        },
      ],
    }));

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "A private photo essay" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: "Private blocks" }));
  fireEvent.click(screen.getByRole("button", { name: "Insert Photo" }));
  await user.upload(screen.getByLabelText("Select block file"), publicPhoto);
  await user.click(screen.getByRole("button", { name: "Add section" }));
  await user.click(screen.getByRole("button", { name: "Photo" }));
  await user.upload(screen.getByLabelText("Select block file"), protectedPhoto);
  await user.click(screen.getByRole("button", { name: "Restrict block 2" }));
  expect(screen.getByRole("group", { name: "Photo 1" })).toBeVisible();
  expect(
    screen.queryByRole("textbox", {
      name: /Section title|Article continuation/,
    }),
  ).toBeNull();
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Publish article" }));

  expect(await screen.findByText("Changes saved.")).toBeVisible();
  const request = jest.mocked(subjectApi.createPublication).mock.calls[0][0];
  expect(request.inlineImages).toHaveLength(1);
  expect(request.inlineImages?.[0].file).toBe(publicPhoto);
  expect(JSON.parse(request.data.description.en ?? "")).toEqual({
    type: "doc",
    content: [
      {
        type: "image",
        attrs: { src: "draft:" + request.inlineImages?.[0].id, alt: "" },
      },
      { type: "protectedBlock", attrs: { orderIndex: 1 } },
    ],
  });
  const uploads = jest.mocked(subjectApi.uploadPublicationFile).mock.calls;
  expect(uploads).toHaveLength(1);
  expect(uploads[0][0]).toMatchObject({ articleId, data: { orderIndex: 0 } });
  expect(uploads[0][0].data.file).toBe(protectedPhoto);
  expect(subjectApi.savePublicationWidget).toHaveBeenCalledWith(
    expect.objectContaining({
      articleId,
      data: expect.objectContaining({
        material: {
          kind: "media",
          items: [{ fileStorageModuleFileId: fileId }],
        },
      }),
    }),
  );
});

it("inserts media after the text and keeps both translations when reordered", async () => {
  const user = userEvent.setup();
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  await user.click(screen.getByRole("button", { name: "Article access" }));
  await user.click(screen.getByRole("radio", { name: "Private blocks" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Article body" }), {
    target: { value: "Original text" },
  });
  await user.click(screen.getByRole("button", { name: "Restrict block 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Insert Photo" }));
  await user.upload(
    screen.getByLabelText("Select block file"),
    new File(["photo"], "inline.png", { type: "image/png" }),
  );
  expect(screen.getAllByText("inline.png")).toHaveLength(1);
  expect(
    screen.queryByRole("combobox", { name: "Choose article attachment" }),
  ).toBeNull();
  expect(screen.getByRole("textbox", { name: "Text 1" })).toHaveValue(
    "Original text",
  );
  await user.click(screen.getByRole("button", { name: "Move section up 2" }));
  expect(screen.getByRole("group", { name: "Photo 1" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Text 2" })).toHaveValue(
    "Original text",
  );
  await user.click(screen.getByRole("tab", { name: "Russian" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Text 2" }), {
    target: { value: "Перевод" },
  });
  await user.click(screen.getByRole("tab", { name: "English" }));
  expect(screen.getByRole("textbox", { name: "Text 2" })).toHaveValue(
    "Original text",
  );
  await user.click(screen.getByRole("tab", { name: "Russian" }));
  expect(screen.getByRole("textbox", { name: "Text 2" })).toHaveValue(
    "Перевод",
  );
});

it("persists contextual insertion and retries the final ordering without duplicating sections", async () => {
  const { savedArticle, firstPlacement, secondPlacement } = renderSavedEditor();
  const addedPlacement = "207b7aa1-1b3d-474d-a249-33cfcf1c96e3";
  const rich = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Inserted section" }],
      },
    ],
  });
  const added = {
    placementId: addedPlacement,
    orderIndex: 3,
    title: { en: "", ru: "" },
    description: { en: rich, ru: "" },
  };
  const appended = {
    ...savedArticle,
    privateWidgets: [...savedArticle.privateWidgets, added],
  };
  const ordered = {
    ...savedArticle,
    privateWidgets: [
      savedArticle.privateWidgets[0],
      { ...added, orderIndex: 1 },
      { ...savedArticle.privateWidgets[1], orderIndex: 2 },
    ],
  };
  const update = jest
    .mocked(subjectApi.updatePublication)
    .mockResolvedValueOnce(savedArticle)
    .mockRejectedValueOnce(new Error("Lost reorder response"))
    .mockResolvedValueOnce(ordered);
  const save = jest
    .mocked(subjectApi.savePublicationWidget)
    .mockResolvedValue(appended);
  fireEvent.click(
    screen.getByRole("button", { name: "Add section after section 2" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Text" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Text 3" }), {
    target: { value: "Inserted section" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Changes saved.");
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0][0].data).toMatchObject({ orderIndex: 3 });
  expect(update).toHaveBeenCalledTimes(3);
  const [firstOrder, retryOrder] = update.mock.calls
    .slice(1)
    .map(([request]) => request.data);
  expect(firstOrder.orderedPlacementIds).toEqual([
    firstPlacement,
    addedPlacement,
    secondPlacement,
  ]);
  expect(retryOrder).toEqual(firstOrder);
  expect(screen.getByRole("textbox", { name: "Text 3" })).toHaveValue(
    "Inserted section",
  );
});

it("moves saved sections by identity without recreating their material", async () => {
  const { savedArticle, firstPlacement, secondPlacement } = renderSavedEditor();
  const ordered = {
    ...savedArticle,
    privateWidgets: [
      { ...savedArticle.privateWidgets[1], orderIndex: 0 },
      { ...savedArticle.privateWidgets[0], orderIndex: 1 },
    ],
  };
  jest
    .mocked(subjectApi.updatePublication)
    .mockResolvedValueOnce(savedArticle)
    .mockResolvedValueOnce(ordered);
  fireEvent.click(screen.getByRole("button", { name: "Move section up 3" }));
  expect(screen.getByRole("group", { name: "Video 3" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Changes saved.");
  expect(subjectApi.savePublicationWidget).not.toHaveBeenCalled();
  expect(
    jest.mocked(subjectApi.updatePublication).mock.calls[1][0].data
      .orderedPlacementIds,
  ).toEqual([secondPlacement, firstPlacement]);
  expect(document.body).toHaveTextContent("notes.pdf");
});

it("preserves an existing material association when changing only its section title", async () => {
  const { savedArticle, firstPlacement } = renderSavedEditor({
    title: "Existing video title",
  });
  const heading = screen.getAllByRole("textbox", { name: "Section title" })[0];
  fireEvent.change(heading, { target: { value: "Video title" } });
  const updated = {
    ...savedArticle,
    privateWidgets: [
      {
        ...savedArticle.privateWidgets[0],
        title: { en: "Video title", ru: "" },
      },
      savedArticle.privateWidgets[1],
    ],
  };
  jest.mocked(subjectApi.savePublicationWidget).mockResolvedValue(updated);
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Changes saved.");
  const [{ data }] = jest.mocked(subjectApi.savePublicationWidget).mock
    .calls[0];
  expect(data).toMatchObject({
    placementId: firstPlacement,
    title: { en: "Video title" },
  });
  expect(data.material).toBeUndefined();
  expect(
    screen.getAllByRole("textbox", { name: "Section title" })[0],
  ).toHaveValue("Video title");
});

it("edits cards in existing publications without offering them for new blocks", async () => {
  renderSavedEditor({
    material: { kind: "features", items: [{ title: { en: "Saved" } }] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add section" }));
  expect(screen.queryByRole("button", { name: "Feature cards" })).toBeNull();
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.change(screen.getByRole("textbox", { name: "Item title" }), {
    target: { value: "First card" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add card" }));
  fireEvent.change(screen.getAllByRole("textbox", { name: "Item title" })[1], {
    target: { value: "Second card" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Move up · Card 2" }));
  expect(
    screen
      .getAllByRole("textbox", { name: "Item title" })
      .map((node) => (node as HTMLInputElement).value),
  ).toEqual(["Second card", "First card"]);
  fireEvent.click(screen.getByRole("button", { name: "Remove · Card 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByRole("textbox", { name: "Item title" })).toHaveValue(
    "Second card",
  );
});
