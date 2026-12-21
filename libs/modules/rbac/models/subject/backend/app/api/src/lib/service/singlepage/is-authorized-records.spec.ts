import { registerRecordRoute } from "@sps/shared-backend-api";
import { Service } from "./is-authorized";

it("applies the same concrete record lookup to an individual path and a normalized batch", async () => {
  const collection = "/api/acl-test/records";
  registerRecordRoute(collection);
  const publicPath = `${collection}/00000000-0000-4000-8000-000000000001`;
  const restrictedPath = `${collection}/00000000-0000-4000-8000-000000000002`;
  const readableRecordPaths = jest
    .fn()
    .mockResolvedValue(new Set([publicPath]));
  const service = new Service({ readableRecordPaths } as never, {} as never);
  await expect(
    service.canReadRecords(undefined, [
      publicPath + "/",
      publicPath,
      restrictedPath,
      collection + "/:uuid",
    ]),
  ).resolves.toEqual(new Set([publicPath]));
  expect(readableRecordPaths).toHaveBeenLastCalledWith(undefined, [
    publicPath,
    restrictedPath,
  ]);
  readableRecordPaths.mockResolvedValue(new Set([restrictedPath]));
  await expect(service.canReadRecord("member", restrictedPath)).resolves.toBe(
    true,
  );
  expect(readableRecordPaths).toHaveBeenLastCalledWith("member", [
    restrictedPath,
  ]);
  readableRecordPaths.mockResolvedValue(new Set());
  await expect(service.canReadRecord("member", restrictedPath)).resolves.toBe(
    false,
  );
});
