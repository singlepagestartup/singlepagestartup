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
import { Component } from "./ClientComponent";

const mutate = jest.fn();
const refetch = jest.fn();

jest.mock("@sps/host/models/page/sdk/client", () => ({
  api: {
    create: () => ({ mutate }),
    update: () => ({ mutate }),
    findById: ({ id }: { id: string }) => ({ data: id ? page : undefined }),
    previewSeo: jest.fn(),
  },
}));
jest.mock("@sps/shared-frontend-client-hooks", () => ({
  useGetAdminFormState: () => ({ status: "idle" }),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  useRecordCreation: () => null,
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils/metadata"),
  ...jest.requireActual(
    `${process.cwd()}/libs/shared/utils/src/lib/routes/seo`,
  ),
  randomWordsGenerator: () => "generated-page",
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(" "),
  getFilePreviewUrl: (url: string) => url,
}));
jest.mock("@sps/ui-adapter", () => ({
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

function renderForm(data?: IModel, language = "en") {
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

  it("WHEN changing page visibility and public content enforcement THEN the draft and saved metadata contain the new indexing policy", async () => {
    jest.mocked(api.previewSeo).mockReturnValue({
      data: { metadata: { robots: { index: false, follow: true } } },
      refetch,
    } as any);
    renderForm(page);
    openTab("SEO");
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    chooseOption("Page visibility", "Public · noindex");
    const checkbox = screen.getByRole("checkbox", {
      name: "Require public content for indexing",
    });
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    await waitFor(() =>
      expect(screen.getByText("Robots preview · noindex, follow")).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            variant: "noindex",
            metadata: {
              ...initialMetadata,
              indexing: { requirePublicContent: true },
            },
          }),
        }),
        expect.anything(),
      ),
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
    openTab("Details");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ metadata: corrected }),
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
