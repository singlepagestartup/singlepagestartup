/**
 * BDD Suite: shared frontend api actions.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

const responsePipeMock = jest.fn();
const transformResponseItemMock = jest.fn();
const prepareFormDataToSendMock = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  isContentCollection: () => false,
  consistencyRequestOptions: (_url: string, options: RequestInit) => options,
  responsePipe: (...args: unknown[]) => responsePipeMock(...args),
  transformResponseItem: (...args: unknown[]) =>
    transformResponseItemMock(...args),
  prepareFormDataToSend: (...args: unknown[]) =>
    prepareFormDataToSendMock(...args),
}));

import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { action as findAction } from "./find";
import { action as countAction } from "./count";
import { action as findByIdAction } from "./find-by-id";
import { action as createAction } from "./create";
import { action as bulkUpdateAction } from "./bulk-update";

describe("shared frontend api actions", () => {
  const originalNextPhase = process.env.NEXT_PHASE;
  const fetchMock = jest.fn();

  beforeEach(() => {
    (global as any).fetch = fetchMock;

    fetchMock.mockResolvedValue({ ok: true } as Response);
    responsePipeMock.mockResolvedValue({ data: { id: "entity-id" } });
    transformResponseItemMock.mockReturnValue({ id: "entity-id" });
    prepareFormDataToSendMock.mockReturnValue("FORM_DATA");

    process.env.NEXT_PHASE = "";
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env.NEXT_PHASE = originalNextPhase;
  });

  it("find builds list request with query params and route tags", async () => {
    await findAction({
      host: "http://localhost:3000",
      route: "/api/ecommerce/products",
      params: { limit: 5 },
      options: {
        headers: {
          "X-Test": "1",
        },
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/api/ecommerce/products?limit=5",
      expect.objectContaining({
        credentials: "include",
        headers: expect.any(Headers),
        next: { tags: ["/api/ecommerce/products"] },
      }),
    );

    expect(fetchMock.mock.calls[0][1].headers.get("X-Test")).toBe("1");
    expect(responsePipeMock).toHaveBeenCalledWith({
      res: expect.any(Object),
      catchErrors: false,
    });
    expect(transformResponseItemMock).toHaveBeenCalledWith({
      data: { id: "entity-id" },
    });
  });

  it("find sends every grouped relation column along with search and pagination", async () => {
    const recordId = "00000000-0000-4000-8000-000000000448";
    await findAction({
      host: "http://localhost:3000",
      route: "/api/rbac/subjects-to-billing-module-transactions/admin-records",
      params: {
        filters: {
          and: [{ column: "transactionId", method: "ilike", value: "0000" }],
          or: [
            { column: "actorId", method: "eq", value: recordId },
            {
              column: "settlementProviderSubjectId",
              method: "eq",
              value: recordId,
            },
          ],
        },
        offset: 10,
        limit: 11,
      },
    });

    const [url] = fetchMock.mock.calls[0];
    expect(Object.fromEntries(new URL(url).searchParams)).toEqual({
      "filters[and][0][column]": "transactionId",
      "filters[and][0][method]": "ilike",
      "filters[and][0][value]": "0000",
      "filters[or][0][column]": "actorId",
      "filters[or][0][method]": "eq",
      "filters[or][0][value]": recordId,
      "filters[or][1][column]": "settlementProviderSubjectId",
      "filters[or][1][method]": "eq",
      "filters[or][1][value]": recordId,
      offset: "10",
      limit: "11",
    });
  });

  it("count builds count request with query params and distinct route tags", async () => {
    responsePipeMock.mockResolvedValueOnce({ data: 12 });
    transformResponseItemMock.mockReturnValueOnce(12);

    const result = await countAction({
      host: "http://localhost:3000",
      route: "/api/ecommerce/products",
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: "default",
            },
          ],
        },
      },
      options: {
        headers: {
          "X-Test": "1",
        },
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/api/ecommerce/products/count?filters[and][0][column]=variant&filters[and][0][method]=eq&filters[and][0][value]=default",
      expect.objectContaining({
        credentials: "include",
        headers: expect.any(Headers),
        next: { tags: ["/api/ecommerce/products/count"] },
      }),
    );

    expect(fetchMock.mock.calls[0][1].headers.get("X-Test")).toBe("1");
    expect(responsePipeMock).toHaveBeenCalledWith({
      res: expect.any(Object),
      catchErrors: false,
    });
    expect(transformResponseItemMock).toHaveBeenCalledWith({
      data: 12,
    });
    expect(result).toBe(12);
  });

  it("findById uses no-store cache header during production build", async () => {
    process.env.NEXT_PHASE = PHASE_PRODUCTION_BUILD;

    await findByIdAction({
      host: "http://localhost:3000",
      route: "/api/ecommerce/products",
      id: "product-1",
      params: {},
      options: {
        headers: {
          "X-Test": "1",
        },
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/api/ecommerce/products/product-1?",
      expect.objectContaining({
        credentials: "include",
        headers: expect.any(Headers),
        next: { tags: ["/api/ecommerce/products/product-1"] },
      }),
    );
    expect(fetchMock.mock.calls[0][1].headers.get("Cache-Control")).toBe(
      "no-store",
    );
    expect(fetchMock.mock.calls[0][1].headers.get("X-Test")).toBe("1");
  });

  it("create sends form-data payload via POST", async () => {
    await createAction({
      host: "http://localhost:3000",
      route: "/api/ecommerce/attributes",
      data: { title: "Color" },
      params: {},
    });

    expect(prepareFormDataToSendMock).toHaveBeenCalledWith({
      data: { title: "Color" },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/api/ecommerce/attributes?",
      expect.objectContaining({
        credentials: "include",
        method: "POST",
        body: "FORM_DATA",
      }),
    );
  });

  it("bulkUpdate sends patch request to /bulk endpoint", async () => {
    await bulkUpdateAction({
      host: "http://localhost:3000",
      route: "/api/ecommerce/products-to-attributes",
      data: [{ productId: "p1", attributeId: "a1" }],
      params: {},
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/api/ecommerce/products-to-attributes/bulk?",
      expect.objectContaining({
        credentials: "include",
        method: "PATCH",
        body: "FORM_DATA",
      }),
    );
  });
});
