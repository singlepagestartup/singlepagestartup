/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { Component } from "../../..";
import { SubjectFiles } from "./SubjectFiles";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { api } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });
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

it("keeps the catalog-scoped table read-only with its supplied filters and endpoint actions", () => {
  (api.find as jest.Mock).mockReturnValue({
    status: "success",
    data: [{ id: "file-link", subjectId: "owner-id", variant: "owner" }],
  });

  render(
    <Component
      language="en"
      variant="admin-v2-table"
      isServer={false}
      relationTable={{
        scope: {
          module: "rbac",
          name: "subject",
          id: "owner-id",
          language: "en",
        },
        module: "rbac",
        name: "subjects-to-file-storage-module-files",
        type: "relation",
        title: "Owned files",
        language: "en",
        apiProps: {
          params: {
            filters: {
              and: [{ column: "subjectId", method: "eq", value: "owner-id" }],
            },
          },
        },
        searchableFields: [{ column: "id", match: "uuid" }],
        columns: [{ label: "Association", cell: (row) => row.id }],
        getEndpoints: (row) => ({
          right: { label: "File", render: () => <p>File for {row.id}</p> },
        }),
      }}
    />,
  );

  expect(api.find).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [{ column: "subjectId", method: "eq", value: "owner-id" }],
        },
      }),
    }),
  );
  expect(screen.getByText("file-link")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add new" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "File" }));
  expect(screen.getByText("File for file-link")).toBeTruthy();
});
