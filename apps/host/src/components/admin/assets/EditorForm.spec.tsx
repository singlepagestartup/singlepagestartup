/** @jest-environment jsdom */
/**
 * BDD Suite: Editing a Blog card and its placement on a public page.
 * Given a grid card with an attached cover, when the administrator edits a
 * model or placement, then only that record is patched through its client SDK.
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { queryClient } from "@sps/shared-frontend-client-api";
import { editorForm } from "../../admin-v2/relations/editor";
import { Component } from "./EditorForm";

jest.mock("client-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "article" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://client.test",
  API_SERVICE_URL: "https://server.test",
}));
jest.mock("@sps/shared-frontend-server-api", () => ({ factory: () => ({}) }));
jest.mock("../../admin-v2/relations/ClientComponent", () => ({
  AdminRelationsProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock("../../admin-v2/relations/bindings", () => {
  const { modelForm, relationForm, relationTable } = jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/table/relations",
  );
  const Article = jest.requireActual(
    "@sps/blog/models/article/frontend/component/src/lib/singlepage/admin-v2/form",
  ).Component;
  const Placement = jest.requireActual(
    "@sps/blog/relations/widgets-to-articles/frontend/component/src/lib/singlepage/admin-v2/form",
  ).Component;
  const Cover = jest.requireActual(
    "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component/src/lib/singlepage/admin-v2/form",
  ).Component;
  const FileForm = jest.requireActual(
    "@sps/file-storage/models/file/frontend/component/src/lib/singlepage/admin-v2/form",
  ).Component;
  return {
    adminModules: {
      "file-storage": {
        modelForms: { file: modelForm(FileForm) },
        relationBindings: {},
      },
      blog: {
        modelForms: { article: modelForm(Article) },
        relationBindings: {
          "widgets-to-articles": relationTable(Placement, {
            renderForm: relationForm(Placement),
          }),
          "articles-to-file-storage-module-files": relationTable(Cover, {
            renderForm: relationForm(Cover),
          }),
        },
      },
    },
  };
});
jest.mock("@sps/file-storage/models/file/frontend/component", () =>
  jest.requireActual(
    "@sps/file-storage/models/file/frontend/component/src/lib/singlepage/admin-v2/select-input",
  ),
);
jest.mock(
  "@sps/file-storage/models/file/frontend/component/src/lib/singlepage/default",
  () => ({ Component: () => null }),
);
jest.mock("@sps/blog/models/article/frontend/component", () =>
  jest.requireActual(
    "@sps/blog/models/article/frontend/component/src/lib/singlepage/admin-v2/select-input",
  ),
);
jest.mock("@sps/blog/models/widget/frontend/component", () =>
  jest.requireActual(
    "@sps/blog/models/widget/frontend/component/src/lib/singlepage/admin-v2/select-input",
  ),
);

const article = {
  id: "c516512b-4bc4-46da-ade7-82d9e871cc7b",
  variant: "card",
  adminTitle: "Accounts",
  title: { en: "Your account" },
  slug: "accounts",
  metadata: { campaign: { name: "launch" } },
};
const widget = {
  id: "ecdf8c04-faca-4995-a66b-235ffea37b48",
  adminTitle: "Grid",
};
const link = {
  id: "002fe1c8-6857-4e8d-a0c4-bae323ee304f",
  variant: "default",
  orderIndex: 2,
  articleId: article.id,
  widgetId: widget.id,
};
const replacement = {
  ...article,
  id: "52fcd7bd-4c33-4516-b461-2aacf8af44a4",
  adminTitle: "Plans",
};
const file = {
  id: "50c148b2-dd49-47bd-95af-b1401cfe690b",
  variant: "default",
  adminTitle: "Original cover",
  slug: "original-cover",
  file: "/cover.png",
  mimeType: "image/png",
};
const newFile = {
  ...file,
  id: "54b68210-92f0-4091-a91a-692e17557bbd",
  adminTitle: "Replacement cover",
  file: "/replacement.png",
};
const cover = {
  id: "ffad0290-4dcf-496f-9948-96f2fd61ad61",
  articleId: article.id,
  fileStorageModuleFileId: file.id,
  orderIndex: 1,
  variant: "guide-cover",
};
const records: Record<string, { id: string }[]> = {
  widgets: [widget],
  articles: [article, replacement],
  "widgets-to-articles": [link],
  "articles-to-file-storage-module-files": [cover],
  files: [file, newFile],
};
const writes = jest.fn();
const onSaved = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
  jest.spyOn(global, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const [, , , name, id] = url.pathname.split("/");
    const rows = records[name] ?? [];
    let data: unknown = id ? rows.find((row) => row.id === id) : rows;
    if (options?.method && options.method !== "GET") {
      const body = JSON.parse(String((options.body as FormData).get("data")));
      writes(options.method, url.origin + url.pathname, body);
      data = { ...(data as object), ...body };
    }
    return new Response(JSON.stringify({ data }), {
      headers: { "Content-Type": "application/json" },
    });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

function open(id: string) {
  const { container } = render(
    <div
      data-module="blog"
      data-model="widget"
      data-id={widget.id}
      data-variant="article-find-grid"
    >
      <section
        data-module="blog"
        data-relation="widgets-to-articles"
        data-id={link.id}
        data-variant="default"
        aria-label="Placement"
      >
        <article
          data-module="blog"
          data-model="article"
          data-variant="card"
          data-id={article.id}
        >
          <div
            data-module="blog"
            data-relation="articles-to-file-storage-module-files"
            data-id={cover.id}
            data-variant="default"
          >
            <div
              data-module="file-storage"
              data-model="file"
              data-id={file.id}
              data-variant="default"
            />
          </div>
        </article>
      </section>
    </div>,
  );
  const node = container.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  const { module, model, relation, variant } = node.dataset;
  const record = {
    module: module!,
    kind: model ? ("model" as const) : ("relation" as const),
    name: (model ?? relation)!,
    id,
    variant: variant!,
    node,
    box: node,
  };
  function Editor() {
    const [writing, setWriting] = useState(false);
    return (
      <Component
        record={record}
        form={editorForm(record)!}
        language="en"
        writing={writing}
        onPending={setWriting}
        onClose={jest.fn()}
        onSaved={onSaved}
        onDeleted={jest.fn()}
      />
    );
  }
  render(<Editor />);
}

it("keeps the article variant and metadata guard when changing its title", async () => {
  open(article.id);
  fireEvent.change(await screen.findByDisplayValue("Accounts"), {
    target: { value: "New title" },
  });
  expect(screen.getByRole("combobox", { name: "Variant" }).textContent).toBe(
    "card",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    "PATCH",
    "https://client.test/api/blog/articles/" + article.id,
    expect.objectContaining({
      adminTitle: "New title",
      variant: "card",
      metadata: article.metadata,
      _expectedMetadata: article.metadata,
    }),
  );
});

it("acknowledges the saved placement even after its target changes in the cache", async () => {
  open(link.id);
  fireEvent.click(await screen.findByRole("option", { name: /Plans/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    "PATCH",
    "https://client.test/api/blog/widgets-to-articles/" + link.id,
    expect.objectContaining({ articleId: replacement.id, widgetId: widget.id }),
  );
});

function publishCoverChange() {
  queryClient.setQueriesData(
    {
      queryKey: ["/api/blog/articles-to-file-storage-module-files/" + cover.id],
    },
    { ...cover, fileStorageModuleFileId: newFile.id },
  );
}

it("blocks a stale placement when a different editor replaces the cover", async () => {
  open(cover.id);
  await screen.findByRole("button", { name: "Save Changes" });
  publishCoverChange();
  await screen.findByText(/available for editing/);
  expect(screen.queryByRole("button", { name: "Save Changes" })).toBeNull();
  expect(onSaved).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
});

it("replaces just the article cover link and keeps its saved role", async () => {
  let confirm!: () => void;
  const pending = new Promise<void>((resolve) => {
    confirm = resolve;
  });
  const fetchRecord = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(async (input, options) => {
    const response = await fetchRecord(input, options);
    if (options?.method === "PATCH") await pending;
    return response;
  });
  open(cover.id);
  fireEvent.click(
    await screen.findByRole("option", { name: /Replacement cover/ }),
  );
  expect(screen.getByRole("combobox", { name: "Variant" }).textContent).toBe(
    "guide-cover",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await screen.findByRole("button", { name: "Saving..." });
  // Realtime can deliver the new endpoint before the PATCH completes.
  await act(async () => {
    publishCoverChange();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(onSaved).not.toHaveBeenCalled();
  confirm();
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    "PATCH",
    "https://client.test/api/blog/articles-to-file-storage-module-files/" +
      cover.id,
    expect.objectContaining({
      articleId: article.id,
      fileStorageModuleFileId: newFile.id,
      variant: cover.variant,
    }),
  );
});

it("saves the nested File independently from the article and its cover link", async () => {
  open(file.id);
  fireEvent.change(await screen.findByDisplayValue(file.adminTitle), {
    target: { value: "Updated file" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    "PATCH",
    "https://client.test/api/file-storage/files/" + file.id,
    expect.objectContaining({ adminTitle: "Updated file" }),
  );
});
