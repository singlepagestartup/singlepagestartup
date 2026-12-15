/**
 * BDD Suite: saturate-headers.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { util as saturateHeaders } from "./index";
import * as clientUtils from "../index";

describe("saturate-headers", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("merges explicit headers with authorization headers", () => {
    jest.spyOn(clientUtils.authorization, "headers").mockReturnValue({
      Authorization: "Bearer token",
    });

    expect(
      saturateHeaders({
        "Content-Type": "application/json",
      }),
    ).toEqual({
      "X-SPS-Consistency": "1",
      "Content-Type": "application/json",
      Authorization: "Bearer token",
    });
  });

  it("returns explicit headers when authorization is empty", () => {
    jest.spyOn(clientUtils.authorization, "headers").mockReturnValue({});

    expect(
      saturateHeaders({
        "X-Request-Id": "req-1",
      }),
    ).toEqual({
      "X-SPS-Consistency": "1",
      "X-Request-Id": "req-1",
    });
  });

  it("preserves Headers and tuple values without mixing session credentials", () => {
    const auth = jest
      .spyOn(clientUtils.authorization, "headers")
      .mockReturnValue({});
    const explicit = new Headers({
      Authorization: "Bearer reader",
      "X-Test": "yes",
    });
    expect(new Headers(saturateHeaders(explicit)).get("Authorization")).toBe(
      "Bearer reader",
    );
    auth.mockReturnValue({ Authorization: "Bearer session" });
    const headers = new Headers(saturateHeaders([...explicit]));
    expect(headers.get("Authorization")).toBe("Bearer session");
    expect(headers.get("X-Test")).toBe("yes");
  });
});
