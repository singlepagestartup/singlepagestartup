/** @jest-environment jsdom */
/**
 * BDD Suite: Page cover in Relations → Files.
 *
 * Given: a Page or File relation table with controlled SDK responses.
 * When: the operator opens the relation or manages a Page cover.
 * Then: the cover UI and relation mutations respect the saved Page scope.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { IScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import { Component } from "./index";

const find = jest.fn();
const findFile = jest.fn();
const create = jest.fn();
const update = jest.fn();
const remove = jest.fn();
const upload = jest.fn();
const removeFile = jest.fn();
const refetch = jest.fn();
const table = jest.fn();

jest.mock(
  "@sps/host/relations/pages-to-file-storage-module-files/sdk/client",
  () => ({
    api: {
      find: (params: unknown) => find(params),
      create: () => ({ mutate: create }),
      update: () => ({ mutate: update }),
      delete: () => ({ mutate: remove, reset: jest.fn() }),
    },
    Provider: ({ children }: any) => children,
  }),
);
jest.mock(
  "@sps/host/relations/pages-to-file-storage-module-files/sdk/server",
  () => ({ api: {} }),
);
jest.mock(
  "@sps/host/relations/pages-to-file-storage-module-files/sdk/model",
  () => ({ insertSchema: { shape: {} } }),
);
jest.mock("./Component", () => ({ Component: () => null }));
jest.mock("../form", () => ({ Component: () => null }));
jest.mock("@sps/shared-frontend-components/singlepage/admin-v2/table", () => ({
  Component: (props: unknown) => {
    table(props);
    return <div>Files table</div>;
  },
}));
jest.mock("@sps/file-storage/models/file/sdk/model", () => ({
  privatePublicationFileVariant: "publication-protected",
}));
jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: {
    create: () => ({ mutate: upload }),
    delete: () => ({ mutate: removeFile }),
    findById: (props: unknown) => findFile(props),
  },
}));
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: ({ form, formFieldName }: any) => (
    <input aria-label="Library" {...form.register(formFieldName)} />
  ),
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  getFilePreviewUrl: (url: string) => url,
}));
jest.mock("@sps/shared-utils", () => ({
  NEXT_PUBLIC_API_SERVICE_URL: "http://api.test",
}));
jest.mock("@sps/shared-utils/localized-text", () => ({
  getLocalizedAlternativeText: () => "Cover",
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({ children, variant, ...props }: any) => (
    <button {...props}>{children}</button>
  ),
  Input: (props: any) => <input {...props} />,
}));

const link = {
  id: "cover-link",
  pageId: "page",
  variant: "cover",
  fileStorageModuleFileId: "prior",
};

function relationTable(
  scope: IScopedRelationTable["scope"] = {
    module: "host",
    name: "page",
    id: "page",
    language: "ru",
  },
): IScopedRelationTable {
  return {
    scope,
    module: "host",
    name: "pages-to-file-storage-module-files",
    type: "relation",
    language: scope.language,
    title: "Files",
    apiProps: {
      params: {
        filters: {
          and: [
            {
              column:
                scope.name === "page" ? "pageId" : "fileStorageModuleFileId",
              method: "eq",
              value: scope.id,
            },
          ],
        },
      },
    },
    searchableFields: [{ column: "id", match: "uuid" }],
    columns: [{ label: "Variant", cell: () => "cover" }],
    getEndpoints: () => ({
      left: { label: "Page", render: () => <div>Page</div> },
      right: { label: "File", render: () => <div>File</div> },
    }),
    edit: { canEdit: () => true, form: () => <div>Edit</div> },
  };
}

function show(
  rows: (typeof link)[] = [],
  scope?: IScopedRelationTable["scope"],
) {
  find.mockReturnValue({ isSuccess: true, data: rows, refetch });
  const scopedTable = relationTable(scope);
  render(
    <Component
      language={scopedTable.language}
      isServer={false}
      variant="admin-v2-table"
      relationTable={scopedTable}
      apiProps={scopedTable.apiProps}
    />,
  );
  return scopedTable;
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const choose = (value: string) =>
  fireEvent.change(screen.getByLabelText("Library"), { target: { value } });

describe("GIVEN a saved Page in Relations → Files", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    findFile.mockImplementation(({ id }: { id: string }) => ({
      isSuccess: true,
      data: id
        ? {
            id,
            adminTitle: id === "prior" ? "Existing cover" : "Library image",
            mimeType: "image/webp",
            file: "/cover.webp",
            variant: id === "locked" ? "protected" : "default",
            ...(id === "private-digest" && { privateDigest: "checksum" }),
          }
        : undefined,
    }));
  });

  it("WHEN opened in the Russian route THEN the cover and table use the saved Page scope, with English controls", () => {
    const scopedTable = show([link]);
    const cover = screen.getByRole("region", { name: "Page cover" });
    expect(within(cover).getByText("Existing cover")).toBeTruthy();
    expect(within(cover).getByRole("img").getAttribute("src")).toBe(
      "http://api.test/public/cover.webp",
    );
    expect(
      within(cover).getByRole("button", { name: "Replace image" }),
    ).toBeTruthy();
    expect(
      within(cover).getByRole("button", { name: "Remove cover" }),
    ).toBeTruthy();
    expect(screen.getByText("Files table")).toBeTruthy();
    expect(find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            { column: "pageId", method: "eq", value: "page" },
            { column: "variant", method: "eq", value: "cover" },
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
        limit: 2,
      },
    });
    expect(table.mock.calls[0][0].relationTable).toBe(scopedTable);
    expect(table.mock.calls[0][0].apiProps).toBe(scopedTable.apiProps);
  });

  it("WHEN applying a library image THEN the public cover relation is created only for an available image", () => {
    show();
    expect(screen.getByText("No page cover selected.")).toBeTruthy();
    click("Choose image");
    choose("locked");
    click("Apply image");
    expect(create).not.toHaveBeenCalled();
    choose("private-digest");
    expect(screen.queryByRole("img")).toBeNull();
    click("Apply image");
    expect(create).not.toHaveBeenCalled();
    choose("pic");
    expect(screen.getByRole("img").getAttribute("src")).toBe(
      "http://api.test/public/cover.webp",
    );
    expect(create).not.toHaveBeenCalled();
    create.mockImplementationOnce((_, callbacks) => callbacks.onSuccess());
    click("Apply image");
    expect(create.mock.calls[0][0]).toMatchObject({
      params: { publicRead: true },
      data: {
        pageId: "page",
        variant: "cover",
        fileStorageModuleFileId: "pic",
      },
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Apply image" })).toBeNull();
  });

  it("WHEN replaced or removed THEN the saved relation ID is used and the File is preserved", () => {
    show([link]);
    click("Replace image");
    choose("new");
    click("Apply image");
    expect(update.mock.calls[0][0]).toEqual({
      id: "cover-link",
      data: { fileStorageModuleFileId: "new" },
    });
    click("Cancel");
    click("Remove cover");
    expect(remove.mock.calls[0][0]).toEqual({ id: "cover-link" });
    expect(create).not.toHaveBeenCalled();
    expect(removeFile).not.toHaveBeenCalled();
  });

  it("WHEN a new image is uploaded THEN it enters the public library before the operator applies it", () => {
    upload.mockImplementationOnce((_, callbacks) =>
      callbacks.onSuccess({ id: "uploaded" }),
    );
    show();
    click("Choose image");
    const file = new File(["test"], "hero.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/upload a new public image/), {
      target: { files: [file] },
    });
    expect(upload.mock.calls[0][0]).toMatchObject({
      data: { file, adminTitle: "hero.png" },
      params: { publicRead: true },
    });
    expect(create).not.toHaveBeenCalled();
    click("Apply image");
    expect(create.mock.calls[0][0].data.fileStorageModuleFileId).toBe(
      "uploaded",
    );
  });

  it("WHEN multiple covers exist THEN the operator can resolve them in the existing Files table", () => {
    show([link, { ...link, id: "second" }]);
    const cover = screen.getByRole("region", { name: "Page cover" });
    expect(within(cover).getByRole("alert").textContent).toContain(
      "Files table",
    );
    expect(within(cover).queryByRole("button")).toBeNull();
    expect(screen.getByText("Files table")).toBeTruthy();
  });

  it("WHEN the same relation opens from a File THEN only its scoped relation table appears", () => {
    const scopedTable = show([link], {
      module: "file-storage",
      name: "file",
      id: "prior",
      language: "en",
    });
    expect(screen.queryByRole("region", { name: "Page cover" })).toBeNull();
    expect(find).not.toHaveBeenCalled();
    expect(screen.getByText("Files table")).toBeTruthy();
    expect(table.mock.calls[0][0].relationTable).toBe(scopedTable);
    expect(table.mock.calls[0][0].apiProps).toBe(scopedTable.apiProps);
  });

  it("WHEN the Page has no saved ID THEN cover controls stay unavailable", () => {
    show([], {
      module: "host",
      name: "page",
      id: "",
      language: "en",
    });
    expect(screen.queryByRole("region", { name: "Page cover" })).toBeNull();
    expect(find).not.toHaveBeenCalled();
  });
});
