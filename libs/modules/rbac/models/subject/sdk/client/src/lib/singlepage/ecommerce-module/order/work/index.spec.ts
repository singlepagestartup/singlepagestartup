/**
 * @jest-environment jsdom
 *
 * BDD Suite: Order updates for the current buyer
 * Given orders scoped to a task and store
 * When delivery changes or the buyer loses access
 * Then open views show current results and stop refreshing finished requests.
 */
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { api } from "@sps/rbac/models/subject/sdk/server";
import type { IOrderWorkView } from "@sps/rbac/models/subject/sdk/model";
import { queryClient } from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { orderWork } from "./index";

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { orderWork: { read: jest.fn() } },
}));

it("subscribes the scoped order query and polls until delivery", async () => {
  jest.useFakeTimers();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } });
  const scope = { id: "buyer", orderId: "order", taskId: "task", storeId: "store" };
  const read = jest.mocked(api.orderWork.read);
  const artifact = { id: "file", path: "/result" };
  let state: IOrderWorkView["state"] = "paid";
  let trackingNumber: string | null = null;
  let revoked = false;
  read.mockImplementation(async ({ orderId, taskId, storeId }) => {
    if (revoked && taskId === "other-task") {
      throw Object.assign(new Error("Access revoked"), { status: 403 });
    }
    return {
      orderId,
      taskId,
      storeId,
      state,
      files: [],
      result: state === "delivered" ? artifact : null,
      receipt: null,
      deliveryStatus: state === "delivered" ? "available" : "pending",
      trackingNumber,
    };
  });

  const mount = (props = scope) =>
    renderHook(() => orderWork.read(props), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: queryClient }, children),
    });
  const advance = (ms: number) =>
    act(async () => { await jest.advanceTimersByTimeAsync(ms); });
  const broadcast = (payload: string, topics: string[] = []) => {
    globalActionsStore.getState().addAction({
      type: "query",
      name: "revalidation",
      requestId: String(Date.now()),
      timestamp: Date.now(),
      props: {},
      result: { payload, topics, createdAt: new Date().toISOString() },
    });
    return advance(250);
  };

  try {
    const buyer = mount();
    const otherTask = mount({ ...scope, taskId: "other-task" });
    const otherStore = mount({ ...scope, storeId: "other-store" });
    await advance(250);
    expect(buyer.result.current.data).toMatchObject({ state: "paid", result: null });
    expect(otherTask.result.current.data?.taskId).toBe("other-task");
    expect(otherStore.result.current.data?.storeId).toBe("other-store");

    const path = "/api/rbac/subjects/buyer/ecommerce-module/orders/order/work";
    state = "preparing";
    await advance(3500);
    expect(buyer.result.current.data?.state).toBe("preparing");

    state = "in-transit";
    await broadcast(path);
    expect(buyer.result.current.data?.state).toBe("in-transit");

    trackingNumber = "tracking";
    await broadcast("/api/ecommerce/orders", ["ecommerce.orders"]);
    expect(buyer.result.current.data?.trackingNumber).toBe("tracking");

    state = "delivered";
    revoked = true;
    await advance(3500);
    expect(buyer.result.current.data).toMatchObject({ state: "delivered", result: artifact });
    expect(otherTask.result.current.error).toMatchObject({ status: 403 });
    expect(otherStore.result.current.data?.state).toBe("delivered");

    const requests = read.mock.calls.length;
    await advance(9000);
    expect(read).toHaveBeenCalledTimes(requests);

    buyer.unmount();
    otherTask.unmount();
    otherStore.unmount();
    await broadcast(path);
    const reopened = mount();
    await advance(250);
    expect(reopened.result.current.data?.result).toEqual(artifact);
    expect(read).toHaveBeenCalledTimes(requests);
  } finally {
    cleanup();
    queryClient.clear();
    queryClient.setDefaultOptions(defaults);
    globalActionsStore.getState().reset();
    jest.useRealTimers();
  }
});
