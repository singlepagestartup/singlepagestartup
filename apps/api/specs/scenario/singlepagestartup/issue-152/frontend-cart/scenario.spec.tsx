/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: issue-152 frontend cart behavior with real API.
 *
 * Given: jsdom renders real module components and JWT cookie for a real subject.
 * When: user clicks Add to cart in the UI.
 * Then: the API returns one item and a freshly mounted cart shows exactly one.
 */

jest.mock("@sps/shared-utils", () => {
  const actual = jest.requireActual("@sps/shared-utils");

  return {
    ...actual,
    prepareFormDataToSend: ({ data }: { data: unknown }) => {
      const body = new URLSearchParams();
      body.set("data", JSON.stringify(data ?? {}));
      return body;
    },
  };
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

jest.mock("wagmi", () => ({
  useConnection: () => ({
    address: undefined,
    isConnected: false,
  }),
}));

jest.mock("@wagmi/core", () => ({
  disconnect: jest.fn(),
  signMessage: jest.fn(),
}));

jest.mock("@sps/shared-frontend-client-web3", () => ({
  ethereumVirtualMachine: {},
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => {
  const { Component: AuthenticationMeDefault } = jest.requireActual(
    "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/me-default",
  );
  const { Component: OrderListQuantityDefault } = jest.requireActual(
    "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/ecommerce-module/order/list/quantity-default",
  );

  const { Component: OrderCreate } = jest.requireActual(
    "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/ecommerce-module/order/create-default/ClientComponent",
  );
  const { Component: CartWidget } = jest.requireActual(
    "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/me/ecommerce-module/cart-default/ClientComponent",
  );

  return {
    Component: (props: Parameters<typeof Subject>[0]) => {
      if (props.variant === "ecommerce-module-order-create-default") {
        return <OrderCreate {...props} />;
      }
      if (props.variant === "me-ecommerce-module-cart-default") {
        return <CartWidget {...props} />;
      }
      if (props.variant === "authentication-me-default") {
        return <AuthenticationMeDefault {...props} />;
      }

      if (props.variant === "ecommerce-module-order-list-quantity-default") {
        return <OrderListQuantityDefault {...props} />;
      }

      return null;
    },
  };
});

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  Provider as ClientApiProvider,
  queryClient,
} from "@sps/shared-frontend-client-api";
import {
  authenticateScenarioSubject,
  type TScenarioSubject,
} from "../test-utils/auth";
import {
  requireEmptyCart,
  removeFixtureCart,
  createCartScenarioFixtures,
  getCartQuantityRaw,
  type TCartScenarioFixtures,
} from "../test-utils/fixtures";

describe("Given: issue-152 frontend cart scenario", () => {
  let subjectId = "";
  let jwt = "";
  let subject: TScenarioSubject["subject"] | undefined;
  let fixtures: TCartScenarioFixtures | null = null;

  beforeAll(async () => {
    const auth = await authenticateScenarioSubject();
    subjectId = auth.id;
    jwt = auth.jwt;
    subject = auth.subject;
    await requireEmptyCart({ subjectId, jwt });
    fixtures = await createCartScenarioFixtures();
  });

  beforeEach(async () => {
    await requireEmptyCart({ subjectId, jwt });
    queryClient.clear();
    document.cookie = `rbac.subject.jwt=${jwt}; path=/`;
  });

  afterEach(async () => {
    if (subjectId && jwt && fixtures)
      await removeFixtureCart({ subjectId, jwt }, fixtures.productId);
  });

  afterAll(async () => {
    queryClient.clear();
    await fixtures?.cleanup();
  });

  it("When: user clicks Add to cart Then: cart badge reflects quantity after reload without cache-bust params", async () => {
    if (!fixtures || !subject) {
      throw new Error("Fixtures were not initialized");
    }
    const scenarioFixtures = fixtures;
    const scenarioSubject = subject;

    const renderScenario = () =>
      render(
        <ClientApiProvider>
          <>
            <Subject
              isServer={false}
              variant="ecommerce-module-order-create-default"
              data={scenarioSubject}
              ecommerceModuleProduct={scenarioFixtures.product}
              ecommerceModuleStore={scenarioFixtures.store}
              billingModule={{ currency: scenarioFixtures.currency }}
              language="en"
            />

            <Subject
              isServer={false}
              variant="me-ecommerce-module-cart-default"
              data={scenarioSubject}
              language="en"
            />
          </>
        </ClientApiProvider>,
      );

    const initialView = renderScenario();
    // Live API requests can outlast the default one-second jsdom wait.
    const options = { timeout: 10000 };

    const addButton = await screen.findByRole(
      "button",
      { name: "Add to cart" },
      options,
    );
    await waitFor(
      () => expect(addButton).toHaveProperty("disabled", false),
      options,
    );
    fireEvent.click(addButton);

    await waitFor(async () => {
      const backendQuantity = await getCartQuantityRaw({
        subjectId,
        jwt,
      });

      expect(backendQuantity).toBe(1);
    }, options);

    initialView.unmount();
    queryClient.clear();
    renderScenario();

    await waitFor(() => {
      const cartWidget = screen.getByRole("button", { name: "Open cart" });
      expect(cartWidget.textContent).toBe("1");
    }, options);
  });
});
