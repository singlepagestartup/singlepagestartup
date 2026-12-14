/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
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
    onValueChange,
  }: {
    label: string;
    disabled: boolean;
    onValueChange: (value: string, empty: boolean) => void;
  }) => (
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
  ),
}));

jest.mock("@sps/ui-adapter", () => ({
  FilePreview: ({ name }: { name: string }) => <span>{name}</span>,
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
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(api.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author", ru: "" } }],
      articles: [],
      article: null,
    },
  } as unknown as ReturnType<typeof api.publicationWorkspace>);
  jest
    .mocked(api.publicationProducts)
    .mockReturnValue({} as ReturnType<typeof api.publicationProducts>);
});

it("keeps the protected body out of public article data and retries only the unfinished attachment", async () => {
  jest.mocked(api.createPublication).mockResolvedValue(publication);
  jest.mocked(api.savePublicationWidget).mockResolvedValue({
    ...publication,
    privateWidgets: [
      {
        placementId: "2b6d59d5-f821-4aeb-98b2-ceedb48610b6",
        orderIndex: 0,
        title: { en: "Chapter one", ru: "" },
        description: { en: "", ru: "" },
      },
    ],
  });
  jest
    .mocked(api.uploadPublicationFile)
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce(publication);

  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "Test publication" },
  });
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
  const dropzone = screen
    .getByText("Drag files here")
    .closest("[data-dragging]")!;
  fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });
  expect(screen.getByText("notes.txt")).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: /Remove from upload.*notes.txt/ }),
  );
  expect(screen.queryByText("notes.txt")).toBeNull();
  const picker = screen.getByRole("button", { name: "Choose attachments" });
  expect(picker).toHaveFocus();
  const input = screen.getByLabelText("Choose attachments");
  const open = jest.spyOn(input, "click");
  fireEvent.click(picker);
  expect(open).toHaveBeenCalledTimes(1);
  fireEvent.change(input, {
    target: { files: [file] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The public section was saved.",
  );
  const create = jest.mocked(api.createPublication);
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "subject",
      socialModuleProfileId: profileId,
      data: expect.objectContaining({ visibility: "private", productIds: [] }),
    }),
  );
  expect(JSON.stringify(create.mock.calls[0]?.[0].data)).toContain(
    "Public opening",
  );
  expect(JSON.stringify(create.mock.calls[0]?.[0].data)).not.toContain(
    "Protected contents",
  );
  const saveWidget = jest.mocked(api.savePublicationWidget);
  expect(saveWidget).toHaveBeenCalledWith(
    expect.objectContaining({
      articleId,
      data: expect.objectContaining({
        description: { en: expect.stringContaining("Protected contents") },
      }),
    }),
  );
  const upload = jest.mocked(api.uploadPublicationFile);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      "/en/rbac/subjects/publications/" + profileId + "/edit/" + articleId,
    ),
  );
  expect(create).toHaveBeenCalledTimes(1);
  expect(saveWidget).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(2);
  expect(upload.mock.calls[0]?.[0]).toEqual(upload.mock.calls[1]?.[0]);
});

it("requires closed material before publishing a paid article", async () => {
  const productId = "2b6d59d5-f821-4aeb-98b2-ceedb48610b6";
  jest.mocked(api.publicationProducts).mockReturnValue({
    data: {
      products: [{ productId, title: { en: "Series pass" }, type: "one_off" }],
      stores: [],
      currencies: [],
    },
  } as unknown as ReturnType<typeof api.publicationProducts>);
  render(<ClientComponent language="en" socialModuleProfileId={profileId} />);

  fireEvent.click(screen.getByRole("radio", { name: /Paid continuation/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Series pass" }));
  expect(screen.getByRole("checkbox", { name: "Series pass" })).toBeChecked();
  expect(screen.queryByRole("button", { name: "Create product" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Add protected text or a private file for the paid continuation.",
  );
  expect(api.createPublication).not.toHaveBeenCalled();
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
  jest.mocked(api.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author", ru: "" } }],
      articles: [old],
      article: old,
    },
  } as unknown as ReturnType<typeof api.publicationWorkspace>);
  jest.mocked(api.updatePublication).mockResolvedValue(old);
  jest.mocked(api.savePublicationWidget).mockResolvedValue(old);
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
  expect(screen.getByRole("radio", { name: "Открытая статья" })).toBeDisabled();
  expect(
    screen.getByRole("textbox", { name: "Заголовок раздела" }),
  ).toHaveValue("Saved heading");
  fireEvent.change(
    screen.getByRole("textbox", { name: "Продолжение статьи" }),
    { target: { value: "Updated protected content" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));

  await waitFor(() =>
    expect(api.savePublicationWidget).toHaveBeenCalledWith(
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

it("keeps unavailable legacy products checked until the author removes them and saves multiple selected products", async () => {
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
  jest.mocked(api.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: profileId, title: { en: "Test author" } }],
      articles: [old],
      article: old,
    },
  } as unknown as ReturnType<typeof api.publicationWorkspace>);
  jest.mocked(api.publicationProducts).mockReturnValue({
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
  } as unknown as ReturnType<typeof api.publicationProducts>);
  const update = jest.mocked(api.updatePublication).mockResolvedValue({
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
  expect(
    screen.getByRole("radio", { name: "Paid continuation" }),
  ).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: /Unavailable product/ }),
  ).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Series pass" }));
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Studio subscription" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(update).not.toHaveBeenCalled();

  fireEvent.click(
    screen.getByRole("checkbox", { name: /Unavailable product/ }),
  );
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
    .mocked(api.createPublication)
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
  expect(api.createPublication).not.toHaveBeenCalled();
  fireEvent.change(summary, { target: { value: "Небольшое описание" } });
  fireEvent.click(submit);
  await waitFor(() => expect(api.createPublication).toHaveBeenCalledTimes(1));
  expect(
    jest.mocked(api.createPublication).mock.calls[0][0].data,
  ).toMatchObject({
    title: { ru: "Новости" },
    productIds: [],
    visibility: "public",
  });
  expect(
    jest.mocked(api.createPublication).mock.calls[0][0].data.title,
  ).not.toHaveProperty("en");
});
