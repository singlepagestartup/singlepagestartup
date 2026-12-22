/** @jest-environment jsdom */
/**
 * BDD Suite: Subject wallet directory.
 * Given two people with distinct payout accounts and multiple pages of wallets.
 * When an administrator changes person, searches by link ID or loses access,
 * Then only the current person's matching wallets are visible while access lasts.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SubjectWallets } from "@sps/rbac/relations/subjects-to-billing-module-wallets/frontend/component";
import QueryString from "qs";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

const id = "3ea9a468-9c2d-4fef-9060-88cc42dcd5e5";
const rows = ["alice", "bob"].flatMap((subjectId) =>
  Array.from({ length: 120 }, (_, i) => ({
    id: subjectId === "alice" && i === 1 ? id : subjectId + "-link-" + i,
    subjectId,
    billingModuleWalletId: subjectId + "-" + i,
    title: "Account " + i,
    variant: i ? "named" : "default",
    workPayout: i === 0,
  })),
);

interface IWalletQuery {
  filters?: {
    and: {
      column: keyof (typeof rows)[number];
      method: string;
      value: string;
    }[];
  };
  offset?: string;
  limit?: string;
}

function directory() {
  let denied = false;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const http = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      const request = new URL(String(url));
      if (
        (options?.method ?? "GET") !== "GET" ||
        request.pathname !== "/api/rbac/subjects-to-billing-module-wallets"
      )
        throw new Error("Unexpected wallet request " + request.pathname);
      if (denied)
        return new Response(JSON.stringify({ message: "Forbidden" }), {
          status: 403,
        });
      const { filters, offset, limit } = QueryString.parse(request.search, {
        ignoreQueryPrefix: true,
      }) as IWalletQuery;
      const start = Number(offset ?? 0);
      const data = rows
        .filter((row) =>
          (filters?.and ?? []).every(
            ({ column, method, value }) =>
              method === "eq" && row[column] === value,
          ),
        )
        .slice(start, start + Number(limit ?? rows.length));
      return new Response(JSON.stringify({ data }));
    });
  const view = (subjectId: string) => (
    <QueryClientProvider client={client}>
      <SubjectWallets
        language="en"
        subjectId={subjectId}
        billingModuleWalletHref={(id) => "/finance/accounts/" + id}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(view("alice"));
  return {
    select: (subjectId: string) => rerender(view(subjectId)),
    revoke: async () => {
      denied = true;
      await client.invalidateQueries();
    },
    close: () => {
      cleanup();
      client.clear();
      http.mockRestore();
    },
  };
}

it("resets the page and payout selection when switching wallet owners", async () => {
  const wallets = directory();
  try {
    const first = await screen.findByRole("link", { name: "alice-0" });
    expect(first.getAttribute("href")).toBe("/finance/accounts/alice-0");
    expect(
      first
        .closest('[data-relation="subjects-to-billing-module-wallets"]')
        ?.getAttribute("data-id"),
    ).toBe("alice-link-0");
    expect(screen.getByText("Selected")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
    const count = screen.getAllByRole("link", { name: /^alice-/ }).length;
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("link", { name: "alice-" + count });
    expect(screen.queryByRole("link", { name: "alice-0" })).toBeNull();
    expect(screen.queryByText("Selected")).toBeNull();
    wallets.select("bob");
    const payout = await screen.findByRole("link", { name: "bob-0" });
    expect(payout.getAttribute("href")).toBe("/finance/accounts/bob-0");
    expect(screen.queryByRole("link", { name: /^alice-/ })).toBeNull();
    expect(screen.getByText("Selected")).toBeTruthy();
  } finally {
    wallets.close();
  }
});

it("keeps a search within the current owner and hides the cached result on denial", async () => {
  const wallets = directory();
  try {
    await screen.findByRole("link", { name: "alice-0" });
    const search = screen.getByPlaceholderText("Search entities...");
    fireEvent.change(search, { target: { value: id } });
    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "alice-0" })).toBeNull();
      expect(screen.getByRole("link", { name: "alice-1" })).toBeTruthy();
    });
    wallets.select("bob");
    await screen.findByRole("link", { name: "bob-0" });
    fireEvent.change(screen.getByPlaceholderText("Search entities..."), {
      target: { value: id },
    });
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "bob-0" })).toBeNull(),
    );
    expect(screen.queryByRole("link", { name: "alice-1" })).toBeNull();
    wallets.select("alice");
    await screen.findByRole("link", { name: "alice-0" });
    await wallets.revoke();
    await screen.findByRole("alert");
    expect(screen.queryByRole("link", { name: /^alice-/ })).toBeNull();
  } finally {
    wallets.close();
  }
});
