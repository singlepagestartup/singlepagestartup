/**
 * BDD Suite: Providers | S3 | Local.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import * as fs from "fs";
import * as path from "path";
import { Provider } from "./index";

describe("Providers | S3 | Local", () => {
  const provider = new Provider({ folder: "test/" });
  const fileName = "testfile.txt";
  const fileBuffer = Buffer.from("Hello, world!");
  const file = new File([fileBuffer], fileName);

  describe("uploadFile", () => {
    it("should upload a file and return its URL", async () => {
      const mkdir = jest.spyOn(fs.promises, "mkdir").mockResolvedValue(undefined);
      const writeFile = jest
        .spyOn(fs.promises, "writeFile")
        .mockResolvedValue(undefined);

      try {
        const url = await provider.uploadFile({
          file,
          options: { fileName: "uploaded" },
        });

        expect(url).toBe("/test/uploaded.txt");
        expect(writeFile).toHaveBeenCalledTimes(1);
        expect(writeFile).toHaveBeenCalledWith(
          path.join(process.cwd(), "public", url),
          fileBuffer,
          { flag: "wx" },
        );
      } finally {
        mkdir.mockRestore();
        writeFile.mockRestore();
      }
    });
  });
});
