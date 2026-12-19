/** @jest-environment jsdom */
/**
 * BDD Suite: Page SEO administration.
 * Given: a Page form, localized metadata and its SEO preview SDK.
 * When: an editor changes fields, preview paths, or tabs.
 * Then: the form preserves the draft and displays the current resolved preview.
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useCallback, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { api } from "@sps/host/models/page/sdk/client";
import type { IModel, IPageSeoResult } from "@sps/host/models/page/sdk/model";
import { Component } from "@sps/host/models/page/frontend/component";

const mutate = jest.fn();
const refetch = jest.fn();

jest.mock("@sps/host/models/page/sdk/client", () => ({
  Provider: ({ children }: { children: React.ReactNode }) => children,
  api: {
    create: () => ({ mutate }),
    update: () => ({ mutate }),
    findById: ({ id }: { id: string }) => ({
      data: id ? currentPage : undefined,
    }),
    previewSeo: jest.fn(),
  },
}));
jest.mock("@sps/host/models/page/sdk/server", () => ({ api: {} }));
jest.mock("../../variants", () => ({
  variants: { "admin-v2-form": jest.requireActual("./index").Component },
}));
jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));
jest.mock("@sps/shared-frontend-client-hooks", () => ({
  useGetAdminFormState: () => ({ status: "idle" }),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  useRecordCreation: () => null,
  RecordCreationProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils/metadata"),
  ...jest.requireActual(
    `${process.cwd()}/libs/shared/utils/src/lib/routes/seo`,
  ),
  ...jest.requireActual(
    `${process.cwd()}/libs/shared/utils/src/lib/routes/page-redirect`,
  ),
  randomWordsGenerator: () => "generated-page",
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(" "),
  getFilePreviewUrl: (url: string) => url,
}));
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
  FormField: ({ name, label, form }: any) => (
    <label>
      {label}
      <input {...form.register(name)} />
    </label>
  ),
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  ...jest.requireActual("@sps/shared-ui-shadcn/tabs"),
  ...jest.requireActual("@sps/shared-ui-shadcn/select/primitives"),
  ...jest.requireActual("@sps/shared-ui-shadcn/checkbox"),
  ...jest.requireActual("@sps/shared-ui-shadcn/radio-group"),
  Button: ({ children, variant, size, ...props }: any) => (
    <button {...props}>{children}</button>
  ),
  Input: (props: any) => <input {...props} />,
  Textarea: (props: any) => <textarea {...props} />,
  Form: ({ children }: any) => <form>{children}</form>,
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "en" },
    languages: [
      { code: "en", title: "English" },
      { code: "ru", title: "Russian" },
    ],
  },
}));

const initialMetadata = {
  seo: { title: { en: "Old title", ru: "Старый" } },
  custom: { flag: true },
};
const page = {
  id: "41c03a00-f834-4f3e-b327-d3e0f6ab4828",
  slug: "blog-article",
  url: "/blog/[blog.articles.slug]",
  title: "[blog.articles.title]",
  description: "Details description",
  variant: "default",
  metadata: initialMetadata,
} as IModel;
let currentPage: IModel | undefined;

function renderForm(data?: IModel, language = "en") {
  currentPage = data;
  render(
    <Component
      data={data}
      language={language}
      isServer={false}
      variant="admin-v2-form"
      pagesToMetadata={data ? () => <div>Metadata relations</div> : undefined}
    />,
  );
}
function openTab(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
}

function chooseOption(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), {
    key: "ArrowDown",
  });
  fireEvent.click(screen.getByRole("option", { name: option }));
}

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
  jest.clearAllMocks();
  currentPage = page;
  refetch.mockResolvedValue({ isSuccess: true });
  jest
    .mocked(api.previewSeo)
    .mockReturnValue({ data: undefined, refetch } as any);
});

describe("GIVEN a Page admin-v2 form with localized metadata and a dynamic URL mask", () => {
  it("WHEN a localized preview path is typed one character at a time THEN the raw path remains unchanged and switching language replaces only its prefix", () => {
    renderForm(page);
    openTab("SEO");
    const path = screen.getByLabelText("Preview path") as HTMLInputElement;
    let typed = "";
    for (const character of "/ru/blog/actual-article") {
      typed += character;
      fireEvent.change(path, { target: { value: path.value + character } });
      expect(path.value).toBe(typed);
    }
    expect(
      screen.getByRole("combobox", { name: "Content language" }).textContent,
    ).toContain("Russian (ru)");
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: typed }),
      expect.any(String),
    );
    chooseOption("Content language", "English (en)");
    expect(path.value).toBe("/en/blog/actual-article");
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/en/blog/actual-article" }),
      expect.any(String),
    );
  });

  it("WHEN any preview path contains a query or fragment THEN its raw value is retained and preview is unavailable", () => {
    renderForm(page);
    openTab("SEO");
    const path = screen.getByLabelText("Preview path") as HTMLInputElement;
    for (const value of [
      "/ru/blog/actual-article?foo=1",
      "/ru/blog/actual-article#heading",
      "/blog/actual-article?foo=1",
      "/blog/actual-article#heading",
    ]) {
      fireEvent.change(path, { target: { value } });
      expect(path.value).toBe(value);
      expect(
        screen.getByText(
          "Enter a path beginning with / without query parameters, # or masks.",
        ),
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    }
    expect(refetch).not.toHaveBeenCalled();
  });

  it("WHEN the active template directly references localized Page SEO THEN the source identifies the editable Page field", async () => {
    jest.mocked(api.previewSeo).mockReturnValue({
      refetch,
      data: {
        metadata: { title: "Old title", description: "Template description" },
        sources: {
          title: "metadata",
          description: "metadata",
          metadata: {
            title: "[host.pages.metadata.seo.title]",
            description: "Template description",
            opengraphImage: "[host.og.image]",
            twitterImage: "https://example.com/social.jpg",
          },
        },
      },
    } as any);
    renderForm(page);
    openTab("SEO");
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    await waitFor(() =>
      expect(
        screen.getByText("Current source · Page SEO (via template)"),
      ).toBeTruthy(),
    );
    expect(
      screen.getByText("Current source · Linked Metadata template"),
    ).toBeTruthy();
    expect(screen.queryByText("[host.og.image]")).toBeNull();
    expect(screen.queryByText("https://example.com/social.jpg")).toBeNull();
  });

  it("WHEN returning from Relations THEN the preview immediately reloads, hides stale results and can retry a failed refresh", async () => {
    jest.useFakeTimers();
    try {
      let result: any = {
        metadata: {
          title: "First preview",
          openGraph: {
            images: [{ url: "https://example.com/old.jpg", alt: "Old cover" }],
          },
        },
        sources: { cover: { kind: "page" } },
      };
      jest.mocked(api.previewSeo).mockImplementation(() => {
        const [data, setData] = useState(result);
        const [error, setError] = useState<Error>();
        const refresh = useCallback(async () => {
          refetch();
          await new Promise((resolve) => setTimeout(resolve, 50));
          if (result instanceof Error) {
            setError(result);
            return { isSuccess: false };
          }
          setData(result);
          setError(undefined);
          return { isSuccess: true };
        }, []);
        return { data, error, refetch: refresh } as any;
      });
      renderForm(page);
      openTab("SEO");
      fireEvent.change(screen.getByLabelText("Preview path"), {
        target: { value: "/blog/actual-article" },
      });
      await act(async () => jest.advanceTimersByTime(550));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText("First preview").length).toBeGreaterThan(0);
      expect(screen.getByText("Page image")).toBeTruthy();
      expect(screen.getByRole("img", { name: "Old cover" })).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: "Refresh preview" }),
      ).toBeNull();
      openTab("Relations 1");
      result = {
        metadata: {
          title: "Updated preview",
          openGraph: {
            images: [{ url: "https://example.com/new.jpg", alt: "New cover" }],
          },
        },
        sources: { cover: { kind: "metadata-file" } },
      };
      act(() => jest.advanceTimersByTime(500));
      expect(refetch).toHaveBeenCalledTimes(1);
      openTab("SEO");
      expect(refetch).toHaveBeenCalledTimes(2);
      expect(screen.queryAllByText("First preview")).toHaveLength(0);
      expect(screen.queryByText("Page image")).toBeNull();
      await act(async () => jest.advanceTimersByTime(50));
      expect(screen.getAllByText("Updated preview").length).toBeGreaterThan(0);
      expect(screen.getByText("Template image")).toBeTruthy();
      expect(screen.getByRole("img", { name: "New cover" })).toBeTruthy();
      openTab("Relations 1");
      result = new Error("Internal template diagnostic");
      openTab("SEO");
      await act(async () => jest.advanceTimersByTime(50));
      expect(refetch).toHaveBeenCalledTimes(3);
      expect(screen.getByText("Could not load preview.")).toBeTruthy();
      expect(screen.queryByText("Internal template diagnostic")).toBeNull();
      expect(screen.queryAllByText("Updated preview")).toHaveLength(0);
      expect(screen.queryByRole("img", { name: "New cover" })).toBeNull();
      result = { metadata: { title: "Recovered preview" } };
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await act(async () => jest.advanceTimersByTime(50));
      expect(refetch).toHaveBeenCalledTimes(4);
      expect(screen.getAllByText("Recovered preview").length).toBeGreaterThan(
        0,
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("WHEN returning from Relations before the first query has settled THEN the new activation does not reuse the old pending preview", async () => {
    jest.useFakeTimers();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const pending: {
      activation?: string;
      resolve: (value: IPageSeoResult) => void;
    }[] = [];
    try {
      jest.mocked(api.previewSeo).mockImplementation((props, activation) =>
        useQuery({
          queryKey: ["preview", props, activation],
          enabled: false,
          retry: false,
          queryFn: () =>
            new Promise<IPageSeoResult>((resolve) =>
              pending.push({ activation, resolve }),
            ),
        }),
      );
      render(
        <QueryClientProvider client={client}>
          <Component
            data={page}
            language="en"
            isServer={false}
            variant="admin-v2-form"
            pagesToMetadata={() => <div>Metadata relations</div>}
          />
        </QueryClientProvider>,
      );
      openTab("SEO");
      fireEvent.change(screen.getByLabelText("Preview path"), {
        target: { value: "/blog/actual-article" },
      });
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(pending).toHaveLength(1);
      openTab("Relations 1");
      openTab("SEO");
      await act(async () => jest.advanceTimersByTimeAsync(1));
      expect(pending).toHaveLength(2);
      expect(pending[0].activation).toBeTruthy();
      expect(pending[1].activation).not.toBe(pending[0].activation);
      await act(async () => {
        pending[0].resolve({
          metadata: {
            metadataBase: "https://example.com",
            title: "Stale pending result",
          },
          structuredData: [],
        });
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(screen.queryAllByText("Stale pending result")).toHaveLength(0);
      await act(async () => {
        pending[1].resolve({
          metadata: {
            metadataBase: "https://example.com",
            title: "Fresh activation result",
          },
          structuredData: [],
        });
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(
        screen.getAllByText("Fresh activation result").length,
      ).toBeGreaterThan(0);
      expect(screen.queryAllByText("Stale pending result")).toHaveLength(0);
    } finally {
      client.clear();
      jest.useRealTimers();
    }
  });

  it("WHEN choosing page visibility THEN all five radio options are visible and the chosen policy is saved without obsolete indexing controls", async () => {
    jest.mocked(api.previewSeo).mockReturnValue({
      data: {
        metadata: {
          title: "Resolved title",
          description: "Resolved description",
          robots: { index: false, follow: true },
        },
      },
      refetch,
    } as any);
    renderForm(page, "ru");
    openTab("SEO");
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    const group = screen.getByRole("radiogroup", { name: "Page visibility" });
    expect(within(group).getAllByRole("radio")).toHaveLength(5);
    const publicPage = within(group).getByRole("radio", {
      name: "Public · allow indexing",
    });
    expect(publicPage.getAttribute("aria-checked")).toBe("true");
    for (const [label, expectedVariant] of [
      ["Hidden · 404", "hidden"],
      ["Public · allow indexing", "default"],
      ["Public · noindex", "noindex"],
    ]) {
      const radio = within(group).getByRole("radio", { name: label });
      fireEvent.click(radio);
      expect(radio.getAttribute("aria-checked")).toBe("true");
      expect(api.previewSeo).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: expect.objectContaining({ variant: expectedVariant }),
        }),
        expect.any(String),
      );
    }
    await waitFor(() =>
      expect(screen.getAllByText("Resolved title").length).toBeGreaterThan(0),
    );
    expect(screen.getAllByText("Resolved description").length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText(/Robots preview/)).toBeNull();
    expect(
      screen.queryByText("Require public content for indexing"),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            variant: "noindex",
            metadata: initialMetadata,
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it.each(["draft", "custom"])(
    "WHEN the saved variant is %s THEN unrelated edits preserve that variant and the visibility options are available for an explicit change",
    async (customVariant) => {
      const metadata = {
        ...initialMetadata,
        indexing: { requirePublicContent: false, custom: { flag: true } },
      };
      const editable = {
        ...initialMetadata,
        indexing: { custom: { flag: true } },
      };
      renderForm({ ...page, variant: customVariant, metadata });
      openTab("SEO");
      expect(
        screen.getByText(
          `Current variant is “${customVariant}”. Choose a visibility option to replace it.`,
        ),
      ).toBeTruthy();
      const radios = within(
        screen.getByRole("radiogroup", { name: "Page visibility" }),
      ).getAllByRole("radio");
      expect(radios).toHaveLength(5);
      expect(
        radios.every((radio) => radio.getAttribute("aria-checked") === "false"),
      ).toBe(true);
      expect(
        JSON.parse(
          (screen.getByLabelText("All metadata (JSON)") as HTMLTextAreaElement)
            .value,
        ),
      ).toEqual(editable);
      openTab("Details");
      fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
        target: { value: "Edited title" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
      await waitFor(() =>
        expect(mutate).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              title: "Edited title",
              variant: customVariant,
              _expectedMetadata: metadata,
              metadata: editable,
            }),
          }),
          expect.anything(),
        ),
      );
    },
  );

  it("WHEN editing only the Details tab THEN save clears the obsolete indexing requirement without opening SEO", async () => {
    const metadata = {
      ...initialMetadata,
      indexing: { requirePublicContent: true },
    };
    renderForm({ ...page, metadata });
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "Edited title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: "Edited title",
            _expectedMetadata: metadata,
            metadata: initialMetadata,
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN a redirect target is entered and visibility changes THEN the inactive settings remain editable and both redirect statuses map to the redirect variant", async () => {
    const metadata = { ...initialMetadata, indexing: { custom: true } };
    renderForm({ ...page, url: "/old-page", metadata });
    openTab("SEO");
    const target = screen.getByRole("textbox", {
      name: "Redirect to",
    }) as HTMLInputElement;
    const redirect301 = screen.getByRole("radio", { name: "Redirect · 301" });
    const redirect308 = screen.getByRole("radio", { name: "Redirect · 308" });
    const json = screen.getByLabelText(
      "All metadata (JSON)",
    ) as HTMLTextAreaElement;
    fireEvent.change(target, { target: { value: "/new-page?from=old#about" } });
    expect(
      screen.getByText("This address has no effect in the selected mode."),
    ).toBeTruthy();
    fireEvent.click(redirect301);
    expect(redirect301.getAttribute("aria-checked")).toBe("true");
    expect(
      screen.queryByText("This address has no effect in the selected mode."),
    ).toBeNull();
    expect(JSON.parse(json.value)).toEqual({
      ...metadata,
      indexing: { custom: true, redirectStatus: 301, redirectTo: target.value },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(mutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          variant: "redirect",
          _expectedMetadata: metadata,
          metadata: JSON.parse(json.value),
        }),
      }),
      expect.anything(),
    );
    fireEvent.click(redirect308);
    expect(redirect308.getAttribute("aria-checked")).toBe("true");
    expect(JSON.parse(json.value).indexing.redirectStatus).toBe(308);
    fireEvent.click(screen.getByRole("radio", { name: "Public · noindex" }));
    expect(
      screen.getByText("This address has no effect in the selected mode."),
    ).toBeTruthy();
    expect(target.disabled).toBe(false);
    expect(target.value).toBe("/new-page?from=old#about");
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(mutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          variant: "noindex",
          metadata: {
            ...metadata,
            indexing: {
              custom: true,
              redirectStatus: 308,
              redirectTo: "/new-page?from=old#about",
            },
          },
        }),
      }),
      expect.anything(),
    );
  });

  it("WHEN an existing redirect is edited through JSON THEN the status and destination controls reflect the draft and save the new redirect", async () => {
    const metadata = {
      ...initialMetadata,
      indexing: { redirectStatus: 301, redirectTo: "/first", custom: true },
    };
    renderForm({ ...page, url: "/old-page", variant: "redirect", metadata });
    openTab("SEO");
    expect(
      screen
        .getByRole("radio", { name: "Redirect · 301" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    const edited = {
      ...metadata,
      indexing: {
        ...metadata.indexing,
        redirectStatus: 308,
        redirectTo: "/ru/second?a=1#b",
      },
    };
    fireEvent.change(screen.getByLabelText("All metadata (JSON)"), {
      target: { value: JSON.stringify(edited) },
    });
    expect(
      screen
        .getByRole("radio", { name: "Redirect · 308" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      (screen.getByRole("textbox", { name: "Redirect to" }) as HTMLInputElement)
        .value,
    ).toBe("/ru/second?a=1#b");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            variant: "redirect",
            metadata: edited,
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it.each([
    "",
    "https://example.com/external",
    "//example.com/external",
    "/old-page",
  ])(
    "WHEN the active redirect target is invalid (%s) THEN an inline error explains the problem and save is blocked even from Details",
    async (invalidTarget) => {
      renderForm({ ...page, url: "/old-page" });
      openTab("SEO");
      fireEvent.click(screen.getByRole("radio", { name: "Redirect · 301" }));
      const target = screen.getByRole("textbox", { name: "Redirect to" });
      fireEvent.change(target, { target: { value: invalidTarget } });
      expect(target.getAttribute("aria-invalid")).toBe("true");
      const error = document.getElementById(
        target.getAttribute("aria-describedby")!,
      );
      expect(error?.getAttribute("role")).toBe("alert");
      expect(error?.textContent).toBeTruthy();
      openTab("Details");
      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
      );
      expect(
        screen.getByText("Correct the metadata in the SEO tab."),
      ).toBeTruthy();
      expect(mutate).not.toHaveBeenCalled();
      openTab("SEO");
      fireEvent.click(
        screen.getByRole("radio", { name: "Public · allow indexing" }),
      );
      expect(target.getAttribute("aria-invalid")).toBe("false");
      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
      );
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ variant: "default" }),
        }),
        expect.anything(),
      );
    },
  );

  it("WHEN a redirect has invalid stored settings THEN the Details tab cannot save until its SEO settings are corrected", async () => {
    renderForm({
      ...page,
      url: "/old-page",
      variant: "redirect",
      metadata: initialMetadata,
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(
      screen.getByText("Correct the metadata in the SEO tab."),
    ).toBeTruthy();
    expect(mutate).not.toHaveBeenCalled();
    openTab("SEO");
    fireEvent.click(screen.getByRole("radio", { name: "Redirect · 308" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Redirect to" }), {
      target: { value: "/valid" },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          variant: "redirect",
          metadata: {
            ...initialMetadata,
            indexing: { redirectStatus: 308, redirectTo: "/valid" },
          },
        }),
      }),
      expect.anything(),
    );
  });

  it("WHEN a Page has URL placeholders THEN both redirect options explain their restriction before selection", () => {
    renderForm(page);
    openTab("SEO");
    const notice = screen.getByText(
      /301 and 308 redirects are unavailable for dynamic URLs/,
    );
    expect(notice.textContent).toContain("[blog.articles.slug]");
    for (const code of [301, 308]) {
      const radio = screen.getByRole("radio", { name: `Redirect · ${code}` });
      expect(radio.hasAttribute("disabled")).toBe(true);
      expect(radio.getAttribute("aria-describedby")).toBe(notice.id);
    }
    expect(
      screen
        .getByRole("radio", { name: "Public · noindex" })
        .hasAttribute("disabled"),
    ).toBe(false);
    const target = screen.getByRole("textbox", { name: "Redirect to" });
    fireEvent.change(target, { target: { value: "/blog" } });
    expect(target.getAttribute("aria-invalid")).toBe("false");
  });

  it("WHEN a dynamic Page is changed to a concrete URL in Details THEN its redirect can be saved using the edited URL", async () => {
    renderForm({
      ...page,
      variant: "redirect",
      metadata: { indexing: { redirectTo: "/new-page", redirectStatus: 308 } },
    });
    openTab("SEO");
    const target = screen.getByRole("textbox", { name: "Redirect to" });
    expect(target.getAttribute("aria-invalid")).toBe("false");
    expect(screen.getByRole("alert").textContent).toContain(
      "Choose another page visibility option",
    );
    openTab("Details");
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "Url" }), {
      target: { value: "/old-page" },
    });
    openTab("SEO");
    expect(screen.queryByText(/redirects are unavailable/)).toBeNull();
    expect(
      screen
        .getByRole("radio", { name: "Redirect · 308" })
        .hasAttribute("disabled"),
    ).toBe(false);
    expect(target.getAttribute("aria-invalid")).toBe("false");
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" })),
    );
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          url: "/old-page",
          variant: "redirect",
        }),
      }),
      expect.anything(),
    );
  });

  it("WHEN editing localized Keywords THEN typing retains delimiters, JSON stays synchronized and save preserves the other locale and metadata", async () => {
    const withKeywords = {
      ...initialMetadata,
      seo: {
        ...initialMetadata.seo,
        keywords: { en: ["old"], ru: ["старое"] },
      },
    };
    renderForm({ ...page, metadata: withKeywords });
    openTab("SEO");
    const keywords = screen.getByLabelText(
      /Keywords \(en\)/,
    ) as HTMLInputElement;
    expect(keywords.value).toBe("old");
    fireEvent.change(keywords, { target: { value: "" } });
    let typed = "";
    for (const character of "first, second,  ") {
      typed += character;
      fireEvent.change(keywords, {
        target: { value: keywords.value + character },
      });
      expect(keywords.value).toBe(typed);
    }
    const json = screen.getByLabelText(
      "All metadata (JSON)",
    ) as HTMLTextAreaElement;
    expect(JSON.parse(json.value)).toEqual({
      ...withKeywords,
      seo: {
        ...withKeywords.seo,
        keywords: { en: ["first", "second"], ru: ["старое"] },
      },
    });
    chooseOption("Content language", "Russian (ru)");
    expect(
      (screen.getByLabelText(/Keywords \(ru\)/) as HTMLInputElement).value,
    ).toBe("старое");
    chooseOption("Content language", "English (en)");
    expect(keywords.value).toBe(typed);
    chooseOption("Content language", "Russian (ru)");
    fireEvent.change(keywords, { target: { value: "черновик, " } });
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...withKeywords,
          seo: {
            ...withKeywords.seo,
            keywords: { en: ["from JSON"], ru: ["из JSON"] },
          },
        }),
      },
    });
    expect(keywords.value).toBe("из JSON");
    chooseOption("Content language", "English (en)");
    expect(keywords.value).toBe("from JSON");
    fireEvent.change(keywords, { target: { value: "from JSON, another, " } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            _expectedMetadata: withKeywords,
            metadata: {
              ...withKeywords,
              seo: {
                ...withKeywords.seo,
                keywords: { en: ["from JSON", "another"], ru: ["из JSON"] },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN a keyword exceeds the schema limit THEN the invalid draft blocks save and can be corrected in the same field", async () => {
    renderForm(page);
    openTab("SEO");
    const keywords = screen.getByLabelText(
      /Keywords \(en\)/,
    ) as HTMLInputElement;
    fireEvent.change(keywords, { target: { value: "a".repeat(121) } });
    expect(keywords.value.length).toBe(121);
    expect(keywords.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(
        screen.getByText("Correct the metadata in the SEO tab."),
      ).toBeTruthy(),
    );
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.change(keywords, { target: { value: "valid keyword" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: {
              ...initialMetadata,
              seo: {
                ...initialMetadata.seo,
                keywords: { en: ["valid keyword"] },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN SEO text is changed and another tab is opened THEN Save preserves other locale values, arbitrary metadata and the existing mask", async () => {
    renderForm(page);
    expect(screen.queryByLabelText("SEO title", { exact: false })).toBeNull();
    openTab("SEO");
    fireEvent.change(screen.getByLabelText(/SEO title/), {
      target: { value: "New title" },
    });
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: "/en/blog/actual-article",
        page: expect.objectContaining({
          id: page.id,
          title: page.title,
          metadata: {
            ...initialMetadata,
            seo: { title: { en: "New title", ru: "Старый" } },
          },
        }),
      }),
      expect.any(String),
    );
    openTab("Relations 1");
    expect(screen.getByText("Metadata relations")).toBeTruthy();
    openTab("SEO");
    expect((screen.getByLabelText(/SEO title/) as HTMLInputElement).value).toBe(
      "New title",
    );
    openTab("Details");
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: page.id,
          data: expect.objectContaining({
            title: page.title,
            _expectedMetadata: initialMetadata,
            metadata: {
              custom: { flag: true },
              seo: { title: { en: "New title", ru: "Старый" } },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN the full JSON is invalid THEN switching tabs keeps the draft and blocks submission until corrected", async () => {
    renderForm(page);
    openTab("SEO");
    const json = screen.getByLabelText("All metadata (JSON)");
    fireEvent.change(json, { target: { value: "{" } });
    openTab("Details");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(
        screen.getByText("Correct the metadata in the SEO tab."),
      ).toBeTruthy(),
    );
    expect(mutate).not.toHaveBeenCalled();
    openTab("SEO");
    expect(
      (screen.getByLabelText("All metadata (JSON)") as HTMLTextAreaElement)
        .value,
    ).toBe("{");
    const corrected = {
      ...initialMetadata,
      indexing: { requirePublicContent: true },
    };
    fireEvent.change(json, { target: { value: JSON.stringify(corrected) } });
    expect(JSON.parse((json as HTMLTextAreaElement).value)).toEqual(
      initialMetadata,
    );
    openTab("Details");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ metadata: initialMetadata }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN creating a Page THEN SEO accepts local fields before the first save", async () => {
    renderForm();
    openTab("SEO");
    expect(
      screen.getByText(
        "Save the page to see the resolved search and social previews.",
      ),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/SEO title/), {
      target: { value: "First title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: { seo: { title: { en: "First title" } } },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN editing SEO in Russian THEN the English form exposes independent Open Graph and X controls and saves the chosen content language", async () => {
    renderForm(page, "ru");
    expect(screen.getByRole("tab", { name: "Details" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Relations 1" })).toBeTruthy();
    openTab("SEO");
    expect(
      screen.getByRole("combobox", { name: "Content language" }).textContent,
    ).toContain("Russian (ru)");
    const graph = screen.getByText("Open Graph").parentElement!;
    const twitter = screen.getByText("X / Twitter").parentElement!;
    const graphTitle = within(graph).getByRole("group", { name: "Title" });
    const graphDescription = within(graph).getByRole("group", {
      name: "Description",
    });
    const twitterTitle = within(twitter).getByRole("group", { name: "Title" });
    const twitterDescription = within(twitter).getByRole("group", {
      name: "Description",
    });
    for (const group of [
      graphTitle,
      graphDescription,
      twitterTitle,
      twitterDescription,
    ]) {
      expect(
        within(group)
          .getByRole("button", { name: "Template" })
          .getAttribute("aria-pressed"),
      ).toBe("true");
      expect(
        within(group).getByRole("button", { name: "Search text" }),
      ).toBeTruthy();
      expect(
        within(group).getByRole("button", { name: "Custom" }),
      ).toBeTruthy();
    }
    fireEvent.click(
      within(graphTitle).getByRole("button", { name: "Search text" }),
    );
    fireEvent.click(
      within(graphDescription).getByRole("button", { name: "Custom" }),
    );
    fireEvent.change(within(graph).getByLabelText("Custom description"), {
      target: { value: "Social description" },
    });
    fireEvent.click(
      within(twitterDescription).getByRole("button", { name: "Search text" }),
    );
    expect(
      within(twitterTitle)
        .getByRole("button", { name: "Template" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: {
              ...initialMetadata,
              seo: {
                ...initialMetadata.seo,
                openGraph: {
                  title: { ru: null },
                  description: { ru: "Social description" },
                },
                twitter: { description: { ru: null } },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });
});
