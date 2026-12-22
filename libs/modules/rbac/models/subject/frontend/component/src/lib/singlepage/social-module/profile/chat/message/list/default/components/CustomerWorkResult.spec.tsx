/** @jest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChatResultFile, CustomerWorkResult } from "./CustomerWorkResult";

const mockOrder = jest.fn();
const mockContent = jest.fn();

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    customerWorkForThread: () => ({
      data: { orderId: "order", storeId: "store", taskId: "task" },
    }),
    orderWork: {
      read: (...args: unknown[]) => mockOrder(...args),
      content: (...args: unknown[]) => mockContent(...args),
    },
  },
}));

const older = { id: "preview", preview: { id: "preview", path: "/preview" } };
const newer = { id: "new", preview: { id: "new", path: "/new" } };

it("keeps the draft in its message and only renders the original in its own message after delivery", () => {
  const client = new QueryClient();
  const loadArtifact = jest.fn();
  const row = (delivered: boolean, fileId = "preview") => (
    <QueryClientProvider client={client}>
      <ChatResultFile
        fileId={fileId}
        language="en"
        source={{
          loadArtifact,
          work: {
            orderId: "order",
            storeId: "store",
            taskId: "task",
            state: delivered ? "delivered" : "paid",
            deliveryStatus: delivered ? "available" : "pending",
            receipt: null,
            trackingNumber: null,
            files: [
              {
                id: "preview",
                createdAt: "",
                price: "2",
                currencyId: "currency",
                preview: { id: "preview", path: "/preview" },
                previewMimeType: "image/jpeg",
                name: "preview.jpg",
                ...(delivered && {
                  original: {
                    id: "original",
                    path: "/original",
                    name: "cover.png",
                    mimeType: "image/png",
                  },
                }),
              },
            ],
            result: {
              id: "original",
              path: "/protected",
              name: "cover.png",
              mimeType: "image/png",
            },
          },
        }}
      />
    </QueryClientProvider>
  );
  const { rerender, unmount } = render(row(false));
  expect(
    screen.getByRole("button", { name: "Preview preview.jpg" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Preview cover.png" }),
  ).toBeNull();
  rerender(row(true));
  expect(
    screen.getByRole("button", { name: "Preview preview.jpg" }),
  ).toBeTruthy();
  rerender(row(true, "original"));
  expect(
    screen.getByRole("button", { name: "Preview cover.png" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Preview preview.jpg" }),
  ).toBeNull();
  rerender(row(false, "original"));
  expect(
    screen.queryByRole("button", { name: "Preview cover.png" }),
  ).toBeNull();
  rerender(row(true, "original"));
  expect(
    screen.getByRole("button", { name: "Preview cover.png" }),
  ).toBeTruthy();
  unmount();
  client.clear();
});

it("does not expose a result or controls for an unknown attachment", () => {
  mockOrder.mockReturnValue({ data: { files: [older, newer] } });
  const { container } = render(
    <CustomerWorkResult
      subjectId="buyer"
      threadId="thread"
      fileId="unrelated"
      language="en"
    />,
  );
  expect(container.firstChild).toBeNull();
});

it("loads the exact private preview linked to an earlier chat message", async () => {
  const queryClient = new QueryClient();
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const gif = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const artifacts = new Map([
    [older.id, new Blob([Uint8Array.from(atob(png), (byte) => byte.charCodeAt(0))])],
    [newer.id, new Blob([Uint8Array.from(atob(gif), (byte) => byte.charCodeAt(0))])],
  ]);
  mockContent.mockImplementation(async ({ artifactId }: { artifactId: string }) => {
    const artifact = artifacts.get(artifactId);
    if (!artifact) throw new Error("Unexpected artifact request");
    return artifact;
  });
  mockOrder.mockReturnValue({
    data: {
      orderId: "order",
      taskId: "task",
      storeId: "store",
      state: "delivered",
      files: [
        {
          ...older,
          createdAt: "2026-01-01T00:00:00Z",
          price: "5",
          currencyId: "currency",
          previewMimeType: "image/png",
          invalidatedByCartEdit: true,
        },
        {
          ...newer,
          createdAt: "2026-01-02T00:00:00Z",
          price: "5",
          currencyId: "currency",
          previewMimeType: "image/gif",
        },
      ],
      result: null,
      receipt: null,
      deliveryStatus: "available",
      trackingNumber: null,
    },
  });
  const createObjectURL = Object.getOwnPropertyDescriptor(
    URL,
    "createObjectURL",
  );
  const revokeObjectURL = Object.getOwnPropertyDescriptor(
    URL,
    "revokeObjectURL",
  );
  const resources = new Map<string, Blob>();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: (blob: Blob) => {
      const url = `blob:preview-${resources.size}`;
      resources.set(url, blob);
      return url;
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: (url: string) => resources.delete(url),
  });
  try {
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <CustomerWorkResult
          subjectId="buyer"
          threadId="thread"
          fileId={older.id}
          language="en"
        />
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Preview Order file preview" }),
    );
    const image = await screen.findByRole("img", {
      name: "Order file preview",
    });
    const blob = resources.get(image.getAttribute("src") ?? "");
    expect(blob).toBeDefined();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob!);
    });
    expect(dataUrl).toBe(`data:image/png;base64,${png}`);
    expect(mockContent).toHaveBeenCalledWith(
      expect.objectContaining({ id: "buyer", orderId: "order", artifactId: older.id }),
    );
    expect(screen.queryByRole("button", { name: /version/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    expect(resources.size).toBe(0);
  } finally {
    if (createObjectURL) {
      Object.defineProperty(URL, "createObjectURL", createObjectURL);
    } else {
      Reflect.deleteProperty(URL, "createObjectURL");
    }
    if (revokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", revokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, "revokeObjectURL");
    }
    queryClient.clear();
  }
});
