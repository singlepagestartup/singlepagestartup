/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { Component } from "./client";
import { SubjectFiles } from "./SubjectFiles";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { api } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";

jest.mock("../..", () => jest.requireActual("./client"));
jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: { find: jest.fn() },
}));
jest.mock(
  "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client",
  () => ({ api: { find: jest.fn() } }),
);

it("reads metadata only for the displayed Subject's owned files", () => {
  (api.find as jest.Mock).mockReturnValue({
    status: "success",
    data: [{ id: "link", fileStorageModuleFileId: "owned", variant: "owner" }],
  });
  (fileStorageModuleFileApi.find as jest.Mock).mockReturnValue({
    isSuccess: true,
    data: [{ id: "owned", adminTitle: "Artwork", mimeType: "image/png" }],
  });
  const { rerender, container } = render(
    <SubjectFiles language="en" subjectId="alice" />,
  );
  expect(api.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [{ column: "subjectId", method: "eq", value: "alice" }],
        },
      }),
    }),
  );
  expect(fileStorageModuleFileApi.find).toHaveBeenCalledWith(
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

  (fileStorageModuleFileApi.find as jest.Mock).mockReturnValue({
    isSuccess: false,
    data: [{ id: "owned", adminTitle: "Artwork", mimeType: "image/png" }],
  });
  rerender(<SubjectFiles language="en" subjectId="alice" />);
  expect(screen.getByText("owned")).toBeTruthy();
  expect(screen.queryByText("Artwork")).toBeNull();
  expect(screen.queryByText("image/png")).toBeNull();
});

it("opens the owner from a File without fetching file metadata or offering ownership changes", () => {
  (fileStorageModuleFileApi.find as jest.Mock).mockClear();
  (api.find as jest.Mock).mockReturnValue({
    status: "success",
    data: [
      {
        id: "link",
        subjectId: "owner-id",
        fileStorageModuleFileId: "file",
        variant: "owner",
      },
    ],
  });
  render(
    <Component
      language="en"
      isServer={false}
      variant="find"
      show="subject"
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "fileStorageModuleFileId",
                method: "eq",
                value: "file",
              },
            ],
          },
        },
      }}
      leftModelAdminFormLabel="Subject"
      leftModelAdminForm={({ data }) => <p>Owner {data?.subjectId}</p>}
    />,
  );
  expect(fileStorageModuleFileApi.find).not.toHaveBeenCalled();
  expect(screen.getByText("owner-id")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add new" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Subject" }));
  expect(screen.getByText("Owner owner-id")).toBeTruthy();
});
