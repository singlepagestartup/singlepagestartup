/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { SeoCover } from "./SeoCover";

const find = jest.fn();
const create = jest.fn();
const update = jest.fn();
const remove = jest.fn();
const upload = jest.fn();
const changed = jest.fn();

jest.mock(
  "@sps/host/relations/pages-to-file-storage-module-files/sdk/client",
  () => ({
    api: {
      find: (params: unknown) => find(params),
      create: () => ({ mutate: create }),
      update: () => ({ mutate: update }),
      delete: () => ({ mutate: remove, reset: jest.fn() }),
    },
  }),
);
jest.mock("@sps/file-storage/models/file/sdk/model", () => ({
  privatePublicationFileVariant: "publication-protected",
}));
jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: {
    create: () => ({ mutate: upload }),
    findById: ({ id }: { id: string }) => ({
      isSuccess: true,
      data: id
        ? {
            id,
            adminTitle: "Library image",
            mimeType: "image/webp",
            file: "/cover.webp",
            variant: id === "locked" ? "protected" : "default",
          }
        : undefined,
    }),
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
const show = (rows: (typeof link)[] = []) => {
  find.mockReturnValue({ isSuccess: true, data: rows, refetch: jest.fn() });
  return render(<SeoCover pageId="page" language="en" onChanged={changed} />);
};
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const choose = (value: string) =>
  fireEvent.change(screen.getByLabelText("Library"), { target: { value } });

describe("Given a Page editor choosing a social image", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("only creates a page cover when an accessible image is explicitly applied", () => {
    show();
    click("Choose image");
    choose("locked");
    click("Apply image");
    expect(create).not.toHaveBeenCalled();
    choose("pic");
    expect(screen.getByRole("img").getAttribute("src")).toBe(
      "http://api.test/public/cover.webp",
    );
    expect(create).not.toHaveBeenCalled();
    click("Apply image");
    expect(create.mock.calls[0][0]).toMatchObject({
      params: { publicRead: true },
      data: {
        pageId: "page",
        variant: "cover",
        fileStorageModuleFileId: "pic",
      },
    });
    expect(changed).not.toHaveBeenCalled();
  });

  it("uses the saved relation ID for replacement and removal, preserving the File", () => {
    show([link]);
    click("Replace image");
    choose("new");
    click("Apply image");
    expect(update.mock.calls[0][0]).toEqual({
      id: "cover-link",
      data: { fileStorageModuleFileId: "new" },
    });
    click("Cancel");
    click("Restore template image");
    expect(remove.mock.calls[0][0]).toEqual({ id: "cover-link" });
    expect(create).not.toHaveBeenCalled();
  });

  it("uploads a library file before offering to link it to the page", () => {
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

  it("does not guess which link to replace when multiple covers exist", () => {
    show([link, { ...link, id: "second" }]);
    expect(screen.getByRole("alert").textContent).toContain("Relations");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps image controls unavailable until the Page itself has an ID", () => {
    render(<SeoCover language="ru" onChanged={changed} />);
    expect(screen.getByText(/Сначала сохраните/)).toBeTruthy();
    expect(find).not.toHaveBeenCalled();
  });
});
