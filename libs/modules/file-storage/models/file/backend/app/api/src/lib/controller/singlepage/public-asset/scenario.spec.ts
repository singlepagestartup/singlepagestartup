/**
 * BDD Suite: public delivery of uploaded files.
 *
 * Given: a running API storing uploads with the local file-storage provider.
 * When: an SVG carrying a script is uploaded through the file-storage create
 *       route and read back from its /public URL and File content route.
 * Then: GET and HEAD answer with the SVG type, X-Content-Type-Options: nosniff
 *       and Content-Security-Policy: sandbox, and the /public URL stops
 *       serving the file once its record is deleted.
 */

import { API_SERVICE_URL, RBAC_SECRET_KEY } from "@sps/shared-utils";

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8">' +
  '<script>document.title = "script ran"</script></svg>';

function operatorHeaders() {
  if (!RBAC_SECRET_KEY) {
    throw new Error("Missing required env variable: RBAC_SECRET_KEY");
  }
  return { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY };
}

async function deleteFile(id: string) {
  return fetch(`${API_SERVICE_URL}/api/file-storage/files/${id}`, {
    method: "DELETE",
    headers: operatorHeaders(),
  });
}

async function removeFixture(id: string, deleted?: Response) {
  const result = deleted ?? (await deleteFile(id));
  expect(result.status).toBe(200);
  const { data } = await result.json();
  const destroyed = await fetch(
    `${API_SERVICE_URL}/api/file-storage/files/${id}/destroy`,
    {
      method: "DELETE",
      headers: { ...operatorHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ deletedAt: data.deletedAt, confirm: true }),
    },
  );
  expect(destroyed.status).toBe(200);
}

describe("public delivery of uploaded files", () => {
  let fileId: string | undefined;
  let publicUrl = "";

  beforeAll(async () => {
    const formData = new FormData();

    formData.append(
      "data",
      JSON.stringify({ adminTitle: "issue-304 scenario fixture" }),
    );
    formData.append(
      "file",
      new File([svg], "issue-304-fixture.svg", { type: "image/svg+xml" }),
    );

    const response = await fetch(`${API_SERVICE_URL}/api/file-storage/files`, {
      method: "POST",
      headers: operatorHeaders(),
      body: formData,
    });
    const payload = await response.json();

    expect(response.status).toBe(201);

    fileId = payload.data.id;
    publicUrl = `${API_SERVICE_URL}/public${payload.data.file}`;
  });

  afterAll(async () => {
    if (fileId) {
      await removeFixture(fileId);
    }
  });

  /**
   * BDD Scenario
   * Given: an SVG with a script, uploaded through the create route.
   * When: its /public URL or File content route is read with GET or HEAD.
   * Then: both routes return SVG with nosniff and a sandbox policy, the content
   *       route disables caching, and GET returns the original bytes while HEAD
   *       returns an empty body.
   */
  it.each([
    { method: "GET", route: "/public" },
    { method: "HEAD", route: "/public" },
    { method: "GET", route: "/api/file-storage/files/:id/content" },
    { method: "HEAD", route: "/api/file-storage/files/:id/content" },
  ])(
    "When: the uploaded SVG is read with $method through $route Then: it carries the expected headers and body",
    async ({ method, route }) => {
      const isPublic = route === "/public";
      const response = await fetch(
        isPublic
          ? publicUrl
          : `${API_SERVICE_URL}/api/file-storage/files/${fileId}/content`,
        {
          method,
          headers: isPublic ? undefined : operatorHeaders(),
        },
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/svg+xml");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("content-security-policy")).toContain(
        "sandbox; default-src 'none'",
      );
      if (!isPublic) {
        expect(response.headers.get("cache-control")).toContain("no-store");
      }
      expect(Buffer.from(await response.arrayBuffer())).toEqual(
        Buffer.from(method === "GET" ? svg : ""),
      );
    },
  );

  it("delivers HTML as a download through both URLs, with identical bytes and no external subresources", async () => {
    const html = '<script src="https://cdn.tailwindcss.com"></script>';
    const form = new FormData();
    form.append(
      "data",
      JSON.stringify({ adminTitle: "HTML delivery fixture" }),
    );
    form.append(
      "file",
      new File([html], "preview.html", { type: "text/html" }),
    );
    const response = await fetch(`${API_SERVICE_URL}/api/file-storage/files`, {
      method: "POST",
      headers: operatorHeaders(),
      body: form,
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    try {
      for (const path of [
        `/public${data.file}`,
        `/api/file-storage/files/${data.id}/content`,
      ]) {
        for (const method of ["GET", "HEAD"]) {
          const result = await fetch(API_SERVICE_URL + path, {
            method,
            headers: operatorHeaders(),
          });
          expect(result.status).toBe(200);
          expect(result.headers.get("content-disposition")).toBe("attachment");
          expect(result.headers.get("content-security-policy")).toContain(
            "sandbox; default-src 'none'",
          );
          expect(result.headers.get("x-content-type-options")).toBe("nosniff");
          expect(await result.text()).toBe(method === "GET" ? html : "");
        }
      }
    } finally {
      await removeFixture(data.id);
    }
  });

  /**
   * BDD Scenario
   * Given: the uploaded SVG and its record.
   * When: the record is deleted through the file-storage delete route.
   * Then: the /public URL no longer serves the file.
   */
  it("When: the record is deleted Then: the file is no longer served", async () => {
    const deleted = await deleteFile(fileId as string);

    expect(deleted.status).toBe(200);

    try {
      const response = await fetch(publicUrl);
      expect(response.status).toBe(404);
    } finally {
      await removeFixture(fileId as string, deleted);
      fileId = undefined;
    }
  });
});
