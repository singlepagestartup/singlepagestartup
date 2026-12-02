import { Controller } from "./controller";

it("exposes only the administrative read of transaction roles", () => {
  const controller = new Controller({} as never);
  expect(
    controller.httpRoutes.map(({ method, path }) => [method, path]),
  ).toEqual([["GET", "/admin-records"]]);
});
