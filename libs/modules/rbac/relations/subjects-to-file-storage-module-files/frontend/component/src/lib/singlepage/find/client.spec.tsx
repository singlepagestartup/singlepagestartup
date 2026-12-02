/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { SubjectFiles } from "./SubjectFiles";
import { api as files } from "@sps/file-storage/models/file/sdk/client";
import { api as ownership } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";

jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: { find: jest.fn() },
}));
jest.mock(
  "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client",
  () => ({ api: { find: jest.fn() } }),
);

it("reads metadata only for the displayed Subject's owned files", () => {
  (ownership.find as jest.Mock).mockReturnValue({
    status: "success",
    data: [{ id: "link", fileStorageModuleFileId: "owned", variant: "owner" }],
  });
  (files.find as jest.Mock).mockReturnValue({
    isSuccess: true,
    data: [{ id: "owned", adminTitle: "Artwork", mimeType: "image/png" }],
  });
  const { rerender, container } = render(
    <SubjectFiles language="en" subjectId="alice" />,
  );
  expect(ownership.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [{ column: "subjectId", method: "eq", value: "alice" }],
        },
      }),
    }),
  );
  expect(files.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [{ column: "id", method: "inArray", value: ["owned"] }],
        },
      }),
    }),
  );
  expect(screen.getByText("Artwork")).toBeTruthy();
  for (const variant of ["admin-v2-table", "admin-v2-table-row"]) {
    expect(
      container.querySelector(
        `[data-module="rbac"][data-relation="subjects-to-file-storage-module-files"][data-variant="${variant}"]`,
      ),
    ).toBeTruthy();
  }
  expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
  expect(screen.getByText("image/png")).toBeTruthy();

  (files.find as jest.Mock).mockReturnValue({
    isSuccess: false,
    data: [{ id: "owned", adminTitle: "Artwork", mimeType: "image/png" }],
  });
  rerender(<SubjectFiles language="en" subjectId="alice" />);
  expect(screen.getByText("owned")).toBeTruthy();
  expect(screen.queryByText("Artwork")).toBeNull();
  expect(screen.queryByText("image/png")).toBeNull();
});
