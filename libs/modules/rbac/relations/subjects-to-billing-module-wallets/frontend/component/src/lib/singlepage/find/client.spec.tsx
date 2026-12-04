/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SubjectWallets } from "./SubjectWallets";
import { useAdminRecords } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client";

jest.mock(
  "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client",
  () => ({ useAdminRecords: jest.fn() }),
);
const billingModuleWalletHref = (id: string) => `/finance/accounts/${id}`;

it("reads each Subject's wallets from the first page and links the selected payout account", () => {
  const find = useAdminRecords as jest.Mock;
  find.mockImplementation(({ params }) => {
    const owner = params.filters.and[0].value;
    const rows = Array.from({ length: 120 }, (_, i) => ({
      id: String(i),
      billingModuleWalletId: `${owner}-${i}`,
      title: "Account " + i,
      variant: i ? "named" : "default",
      workPayout: i === 0,
    }));
    return {
      status: "success",
      data: rows.slice(params.offset, params.offset + params.limit),
    };
  });
  const { rerender, container } = render(
    <SubjectWallets
      language="en"
      subjectId="alice"
      billingModuleWalletHref={billingModuleWalletHref}
    />,
  );
  expect(
    screen.getByRole("link", { name: "alice-0" }).getAttribute("href"),
  ).toBe("/finance/accounts/alice-0");
  expect(screen.getByText("Selected")).toBeTruthy();
  for (const variant of ["admin-v2-table", "admin-v2-table-row"]) {
    expect(
      container.querySelector(
        `[data-module="rbac"][data-relation="subjects-to-billing-module-wallets"][data-variant="${variant}"]`,
      ),
    ).toBeTruthy();
  }
  expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
  const pageSize = find.mock.lastCall[0].params.limit - 1;
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
  expect(screen.getByRole("link", { name: `alice-${pageSize}` })).toBeTruthy();
  rerender(
    <SubjectWallets
      language="en"
      subjectId="bob"
      billingModuleWalletHref={billingModuleWalletHref}
    />,
  );
  expect(find).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: { and: [{ column: "subjectId", method: "eq", value: "bob" }] },
        offset: 0,
      }),
    }),
  );
  expect(screen.queryByText(`alice-${pageSize}`)).toBeNull();
  expect(screen.getByRole("link", { name: "bob-0" })).toBeTruthy();
});

it("keeps the current Subject filter when searching and hides cached rows when access is denied", async () => {
  const find = useAdminRecords as jest.Mock;
  const data = [
    { id: "owned", billingModuleWalletId: "wallet", variant: "default" },
  ];
  find.mockReturnValue({ status: "success", data });
  const { rerender } = render(
    <SubjectWallets
      language="en"
      subjectId="alice"
      billingModuleWalletHref={billingModuleWalletHref}
    />,
  );
  const id = "3ea9a468-9c2d-4fef-9060-88cc42dcd5e5";
  fireEvent.change(screen.getByPlaceholderText("Search entities..."), {
    target: { value: id },
  });
  await waitFor(() =>
    expect(find).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: "alice" },
              { column: "id", method: "eq", value: id },
            ],
          },
        }),
      }),
    ),
  );
  expect(screen.getByRole("link", { name: "wallet" })).toBeTruthy();
  find.mockReturnValue({ status: "error", data });
  rerender(
    <SubjectWallets
      language="en"
      subjectId="alice"
      billingModuleWalletHref={billingModuleWalletHref}
    />,
  );
  expect(screen.queryByRole("link", { name: "wallet" })).toBeNull();
  expect(screen.getByRole("alert")).toBeTruthy();
});
