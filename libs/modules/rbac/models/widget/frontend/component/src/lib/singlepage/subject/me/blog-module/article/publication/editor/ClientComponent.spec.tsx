/** @jest-environment jsdom */
/**
 * BDD Suite: Publication editor.
 * Given: a draft with public text, protected sections and attachments.
 * When: the author selects access products, edits sections or retries a save.
 * Then: the editor preserves the draft and keeps protected material out of public article data.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationDetail } from "@sps/rbac/models/subject/sdk/model";
import { Attachments } from "./Attachments";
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
  TipTapEditor: ({
    label,
    disabled,
    blockMenu,
    blockActions,
    onInsertPhoto,
    onValueChange,
  }: {
    label: string;
    disabled: boolean;
    blockMenu?: boolean;
    blockActions?: { id: string; onSelect: () => void }[];
    onInsertPhoto?: (file: File) => string | undefined;
    onValueChange: (value: string, empty: boolean) => void;
  }) => (
    <>
      {blockMenu && onInsertPhoto && (
        <input
          type="file"
          aria-label={"Insert in " + label}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            const src = file && onInsertPhoto(file);
            if (src)
              onValueChange(
                JSON.stringify({
                  type: "doc",
                  content: [{ type: "image", attrs: { src, alt: "" } }],
                }),
                false,
              );
          }}
        />
      )}
      {blockMenu && blockActions && (
        <button
          type="button"
          onClick={
            blockActions.find((action) => action.id === "media")?.onSelect
          }
        >
          Insert protected media
        </button>
      )}
      <textarea
        aria-label={label}
        disabled={disabled}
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
  DraftFile: () => null,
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
  render(
    <Attachments
      language="en"
      saved={[file]}
      selected={[]}
      disabled={false}
      onSelect={jest.fn()}
      onRemove={jest.fn()}
    />,
  );
  const preview = screen.getByRole("button", { name: "Preview lesson.webm" });
  expect(
    preview.closest('[data-module="file-storage"][data-model="file"]'),
  ).toHaveAttribute("data-id", file.id);
  fireEvent.click(preview);
  const video = screen.getByLabelText(file.name, { selector: "video" });
  expect(video).toHaveAttribute("src", `/api/private-media/files/${file.id}`);
  expect(video).toHaveAttribute("controlslist", "nodownload");
  expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
});

it("keeps the protected body out of public article data and retries an interrupted attachment before saving the text", async () => {
  const savedFile = {
    id: "72b31919-637c-4a46-824c-c9f0873201d5",
    orderIndex: 0,
    name: "notes.txt",
    mimeType: "text/plain",
  };
  const savedAppendix = {
    id: "61da37b8-2fa5-41b8-9ac2-0e61eab2ae59",
    orderIndex: 1,
    name: "appendix.txt",
    mimeType: "text/plain",
  };
  let savedArticle = publication;
  jest.mocked(subjectApi.createPublication).mockImplementation(async ({ data }) => {
    savedArticle = {
      ...publication,
      description: { ...publication.description, ...data.description },
    };
    return savedArticle;
  });
  jest.mocked(subjectApi.savePublicationWidget).mockImplementation(async ({ data }) => {
    savedArticle = {
      ...savedArticle,
      privateWidgets: [
        {
          placementId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b6",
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
      savedArticle = { ...savedArticle, privateFiles: [savedFile, savedAppendix] };
      return savedArticle;
    });

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "Test publication" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: /Private continuation/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "Introduction" }), {
    target: { value: "Public opening" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Section title" }), {
    target: { value: "Chapter one" },
  });
  fireEvent.change(
    screen.getByRole("textbox", { name: "Article continuation" }),
    { target: { value: "Protected contents" } },
  );
  expect(screen.getByRole("radio", { name: /Public article/ })).toBeDisabled();
  expect(
    screen.getByRole("radio", { name: /Public article/ }),
  ).toHaveAccessibleDescription(
    "Clear the unsaved protected text and remove the selected files to make the article public.",
  );
  const file = new File(["synthetic contents"], "notes.txt", {
    type: "text/plain",
  });
  const appendix = new File(["Additional notes"], "appendix.txt", {
    type: "text/plain",
  });
  const dropzone = screen
    .getByText("Drag files here")
    .closest("[data-dragging]")!;
  fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });
  const queued = screen.getByText("notes.txt");
  expect(queued).toBeVisible();
  expect(queued.closest('[data-model="file"]')).toBeNull();
  expect(queued.closest('[data-model="article"]')).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: /Remove from upload.*notes.txt/ }),
  );
  expect(screen.queryByText("notes.txt")).toBeNull();
  const picker = screen.getByRole("button", { name: "Choose attachments" });
  expect(picker).toHaveFocus();
  await userEvent.setup().upload(screen.getByLabelText("Choose attachments"), [
    file,
    appendix,
  ]);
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
  expect(jest.mocked(subjectApi.savePublicationWidget).mock.calls.map(([request]) => request)).toEqual([
    expect.objectContaining({
      articleId,
      data: expect.objectContaining({
        description: { en: expect.stringContaining("Protected contents") },
      }),
    }),
  ]);
  expect(savedArticle.privateWidgets[0]).toMatchObject({
    title: { en: "Chapter one" },
    description: { en: expect.stringContaining("Protected contents") },
  });
  expect(jest.mocked(subjectApi.uploadPublicationFile).mock.calls.map(([request]) => ({
    articleId: request.articleId,
    name: request.data.file.name,
    orderIndex: request.data.orderIndex,
  }))).toEqual([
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
  fireEvent.click(screen.getByRole("radio", { name: /Paid continuation/ }));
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
    "Add protected text or a private file for the paid continuation.",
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
  await user.click(screen.getByRole("radio", { name: /Платное продолжение/ }));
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
  expect(access).toHaveAccessibleDescription("Платное продолжение");
  await user.click(access);
  expect(screen.getByText("Выбрано 1")).toBeVisible();
  screen.getByRole("button", { name: "Выбрать продукты" }).focus();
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
  fireEvent.change(
    screen.getByRole("textbox", { name: "Продолжение статьи" }),
    { target: { value: "Updated protected content" } },
  );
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
  expect(
    screen.getByRole("radio", { name: "Paid continuation" }),
  ).toBeChecked();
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
  await waitFor(() => expect(subjectApi.createPublication).toHaveBeenCalledTimes(1));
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
  fireEvent.click(screen.getByRole("radio", { name: "Private continuation" }));
  function addText() {
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
  }
  addText();
  const fields = () =>
    screen.getAllByRole("textbox", { name: "Section title" });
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
  fireEvent.click(screen.getByRole("button", { name: "Remove section 1" }));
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
  for (const [request] of jest.mocked(subjectApi.updatePublication).mock.calls) {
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
    .mockResolvedValueOnce(withFile);
  const create = jest.mocked(subjectApi.createPublication).mockResolvedValue(publication);

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "A private slide" },
  });
  await user.click(screen.getByRole("button", { name: "Article access" }));
  await user.click(screen.getByRole("radio", { name: "Private continuation" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Introduction" }), {
    target: { value: "Public opening" },
  });
  await user.click(screen.getByRole("button", { name: "Change block type" }));
  await user.click(screen.getByRole("button", { name: "Slides" }));
  const title = screen.getByRole("textbox", { name: "Item title" });
  await user.type(title, "First slide{Enter}");
  expect(subjectApi.createPublication).not.toHaveBeenCalled();

  const file = new File(["synthetic contents"], "slide.png", {
    type: "image/png",
  });
  await user.upload(screen.getByLabelText("Upload file"), file);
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
          items: [
            { title: { en: "First slide" }, fileStorageModuleFileId: fileId },
          ],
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
  expect(JSON.stringify(create.mock.calls[0][0].data)).not.toContain("First slide");
  expect(upload.mock.calls.map(([request]) => request)).toEqual([
    expect.objectContaining({ articleId, data: { file, orderIndex: 0 } }),
  ]);
  expect(save.mock.calls.map(([request]) => request)).toEqual([
    interruptedRequest,
    interruptedRequest,
  ]);
  expect(mockReplace).toHaveBeenCalledWith(
    "/en/rbac/subjects/publications/" + profileId + "/edit/" + articleId,
  );
});

it("keeps a slide draft until the author confirms changing the block type", async () => {
  const user = userEvent.setup();
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  await user.click(screen.getByRole("button", { name: "Article access" }));
  await user.click(screen.getByRole("radio", { name: "Private continuation" }));
  await user.click(screen.getByRole("button", { name: "Change block type" }));
  await user.click(screen.getByRole("button", { name: "Slides" }));
  await user.type(
    screen.getByRole("textbox", { name: "Item title" }),
    "My slide",
  );

  await user.click(screen.getByRole("button", { name: "Change block type" }));
  await user.click(screen.getByRole("button", { name: "Text" }));
  expect(screen.getByRole("textbox", { name: "Item title" })).toHaveValue(
    "My slide",
  );
  await user.click(screen.getByRole("button", { name: "Cancel" }));

  expect(screen.getByRole("textbox", { name: "Item title" })).toHaveValue(
    "My slide",
  );
  await user.click(screen.getByRole("button", { name: "Change block type" }));
  await user.click(screen.getByRole("button", { name: "Text" }));
  await user.click(screen.getByRole("button", { name: "Replace material" }));
  expect(screen.queryByRole("textbox", { name: "Item title" })).toBeNull();
  expect(
    screen.getByRole("textbox", { name: "Article continuation" }),
  ).toBeVisible();
  await user.type(
    screen.getByRole("textbox", { name: "Title" }),
    "Publication",
  );
  await user.type(
    screen.getByRole("textbox", { name: "Introduction" }),
    "Public introduction",
  );
  await user.type(
    screen.getByRole("textbox", { name: "Section title" }),
    "A section without a body",
  );
  await user.click(screen.getByRole("button", { name: "Publish article" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Add text or material to the protected section.",
  );
  expect(subjectApi.createPublication).not.toHaveBeenCalled();
  expect(subjectApi.savePublicationWidget).not.toHaveBeenCalled();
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
  const picker = screen.getByLabelText("Insert in Article body");
  const original = new File(["removed"], "removed.png", { type: "image/png" });
  const replacement = new File(["retained"], "retained.png", {
    type: "image/png",
  });
  fireEvent.change(picker, { target: { files: [original] } });
  fireEvent.change(picker, { target: { files: [replacement] } });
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
  await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2));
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

it("keeps the body photo picker out of private sections and the summary", async () => {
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
  jest.mocked(subjectApi.savePublicationWidget).mockResolvedValue(withFile);

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "A private photo essay" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Article access" }));
  fireEvent.click(screen.getByRole("radio", { name: "Private continuation" }));
  expect(screen.getAllByLabelText(/^Insert in /)).toEqual([
    screen.getByLabelText("Insert in Introduction"),
  ]);
  await user.upload(screen.getByLabelText("Insert in Introduction"), publicPhoto);
  fireEvent.click(
    screen.getByRole("button", { name: "Insert protected media" }),
  );
  expect(
    screen.getByRole("button", { name: "Change block type" }),
  ).toHaveTextContent("Image, video, or file");
  await user.upload(screen.getByLabelText("Upload file"), protectedPhoto);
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
