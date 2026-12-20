/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import { Component as Byline } from "./index";
import { Component as AuthorByline } from "../author-byline-default";
import { Component as AuthorCard } from "../author-card-default";
import type { IAuthorSummary } from "@sps/social/models/profile/sdk/model";
import { Component as Author } from "../../../../../../../../relations/profiles-to-blog-module-articles/frontend/component/src/lib/singlepage/author-default";
const mockRead = jest.fn((_props: any) => ({
  data: undefined,
  isLoading: true,
}));
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "byline-test" }));
jest.mock("@sps/social/models/profile/sdk/client", () => ({
  Provider: ({ children }: any) => <>{children}</>,
  api: { findById: (props: any) => mockRead(props) },
}));
jest.mock("@sps/social/models/profile/sdk/server", () => ({
  api: { findById: async () => null },
}));
jest.mock(
  "@sps/social/relations/profiles-to-blog-module-articles/sdk/client",
  () => ({
    Provider: ({ children }: any) => <>{children}</>,
    api: { findById: (props: any) => mockRead(props) },
  }),
);
jest.mock(
  "@sps/social/relations/profiles-to-blog-module-articles/sdk/server",
  () => ({ api: { findById: async () => null } }),
);
jest.mock(
  "@sps/social/relations/profiles-to-file-storage-module-files/frontend/component",
  () => ({ Component: () => null }),
);
jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: () => null,
  BylineSkeleton: jest.requireActual("./Skeleton").Skeleton,
}));
jest.mock("@sps/shared-ui-shadcn", () => ({ TipTap: () => null }));
it("identifies each public avatar as its own file and leaves initials on the Profile", () => {
  const author: IAuthorSummary = {
    id: "profile-a",
    title: { en: "Guest author" },
    subtitle: {},
    description: {},
    articleCount: 0,
    productCount: 0,
    avatar: {
      id: "image-a",
      file: "/cover.png",
      mimeType: "image/png",
      extension: "png",
      alt: null,
      title: null,
      width: 80,
      height: 80,
    },
  };
  const props = {
    language: "en",
    dataSource: "props",
    isServer: false,
  } as const;
  const { container } = render(
    <>
      <AuthorByline {...props} variant="author-byline-default" data={author} />
      <AuthorCard {...props} variant="author-card-default" data={author} />
      <AuthorCard
        {...props}
        variant="author-card-default"
        data={{ ...author, avatar: null }}
      />
    </>,
  );
  const images = container.querySelectorAll(
    'img[data-module="file-storage"][data-model="file"]',
  );
  expect(images).toHaveLength(2);
  for (const image of images) {
    expect(image).toHaveAttribute("data-id", "image-a");
    expect(image.closest('[aria-hidden="true"]')).toBeNull();
    expect(image.closest('[data-model="profile"]')).toHaveAttribute(
      "data-id",
      "profile-a",
    );
  }
});
it.each(["xs", "sm"] as const)(
  "the real shared client readers show one %s byline skeleton for both Profile and author association loading",
  (size) => {
    const { container, unmount } = render(
      <Byline
        isServer={false}
        variant="byline"
        data={{ id: "profile-a" } as any}
        language="en"
        size={size}
      />,
    );
    expect(
      container.querySelectorAll('[data-variant="byline-loading"]'),
    ).toHaveLength(1);
    expect(container.querySelector('[data-variant="byline"]')).toBeNull();
    unmount();
    const association = render(
      <Author
        isServer={false}
        variant="author-default"
        data={{ id: "author-link" } as any}
        language="en"
        size={size}
      />,
    );
    expect(
      association.container.querySelectorAll('[data-variant="byline-loading"]'),
    ).toHaveLength(1);
    expect(
      association.container.querySelector('[data-variant="author-default"]'),
    ).toBeNull();
  },
);
