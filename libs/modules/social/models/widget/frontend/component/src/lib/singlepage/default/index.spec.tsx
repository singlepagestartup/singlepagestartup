/** @jest-environment jsdom */
import { render, screen, waitFor } from "@testing-library/react";
import { renderToPipeableStream } from "react-dom/server";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers";
import { queryClient } from "@sps/shared-frontend-client-api";
import { Component } from "@sps/social/models/widget/frontend/component";
import type { IModel } from "./interface";

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "widget" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.test",
  API_SERVICE_URL: "https://internal.test",
}));
jest.mock("../variants", () => ({
  variants: { default: jest.requireActual("./index").Component },
}));

const data = {
  id: "widget",
  className: "social-widget",
  variant: "default",
} as IModel;
const path = "/api/social/widgets/widget";

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

it("loads the saved widget through the public Social SDK", async () => {
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      expect(new URL(String(input)).pathname).toBe(path);
      expect(new URL(String(input)).origin).toBe("https://public.test");
      return new Response(JSON.stringify({ data }));
    });
  render(
    <Component data={data} variant="default" isServer={false} language="en" />,
  );
  await screen.findByText("Generated variant");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
});

it("loads the saved widget through the server Social SDK", async () => {
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      expect(new URL(String(input)).pathname).toBe(path);
      expect(new URL(String(input)).origin).toBe("https://internal.test");
      return new Response(JSON.stringify({ data }));
    });
  globalThis.setImmediate ??= setImmediate;
  const html = await new Promise<string>((resolve, reject) => {
    const output = new PassThrough();
    let html = "";
    output.setEncoding("utf8");
    output.on("data", (chunk) => {
      html += chunk;
    });
    output.on("end", () => resolve(html));
    output.on("error", reject);
    const stream = renderToPipeableStream(
      <Component data={data} variant="default" isServer language="en" />,
      { onAllReady: () => stream.pipe(output), onError: reject },
    );
  });
  expect(html).toContain("social-widget");
  expect(request).toHaveBeenCalledTimes(1);
});

it("renders already loaded data without an SDK request", () => {
  const request = jest.spyOn(globalThis, "fetch");
  render(
    <Component
      data={data}
      dataSource="props"
      variant="default"
      isServer={false}
      language="en"
    />,
  );
  expect(screen.getByText("Generated variant")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});
