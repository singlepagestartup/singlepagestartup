/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { LinkedFile } from "./LinkedFile";

jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: { find: jest.fn() },
}));
jest.mock("@sps/file-storage/frontend/component", () => ({
  AdminV2FileForm: ({ data }: { data: { adminTitle: string } }) => (
    <p>{data.adminTitle}</p>
  ),
}));

it("keeps the linked ID visible when the public File reader withholds the record", () => {
  jest
    .mocked(fileStorageModuleFileApi.find)
    .mockReturnValue({ status: "success", data: [] } as unknown as ReturnType<
      typeof fileStorageModuleFileApi.find
    >);
  render(<LinkedFile id="linked-file" language="en" />);
  expect(fileStorageModuleFileApi.find).toHaveBeenCalledWith({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: "linked-file" }] },
      limit: 1,
    },
  });
  expect(screen.getByText("linked-file")).toBeTruthy();
  expect(
    screen.getByText("File metadata is unavailable in this view."),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Save Changes" })).toBeNull();
});

it("opens the ordinary file editor for a publicly readable record", () => {
  jest.mocked(fileStorageModuleFileApi.find).mockReturnValue({
    status: "success",
    data: [{ id: "linked-file", adminTitle: "Cover image" }],
  } as unknown as ReturnType<typeof fileStorageModuleFileApi.find>);
  render(<LinkedFile id="linked-file" language="en" />);
  expect(screen.getByText("Cover image")).toBeTruthy();
});
