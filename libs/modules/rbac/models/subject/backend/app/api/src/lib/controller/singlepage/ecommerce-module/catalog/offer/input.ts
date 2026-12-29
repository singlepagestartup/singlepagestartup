import type { Context } from "hono";
import { STORE_PRODUCT_CREATE_MAX_IMAGES } from "@sps/shared-utils";

export async function readProductCreation(c: Context) {
  const images: File[] = [];
  let body: unknown;
  if (
    c.req
      .header("Content-Type")
      ?.toLowerCase()
      .startsWith("multipart/form-data")
  ) {
    const form = await c.req.formData().catch(() => undefined);
    const fields = form?.getAll("data");
    if (!form || fields?.length !== 1 || typeof fields[0] !== "string") {
      throw new Error("Validation error. Expected one offer data field");
    }
    for (const [name, field] of form.entries()) {
      if (name === "data") {
        continue;
      }
      if (
        name !== "images" ||
        typeof field === "string" ||
        images.length >= STORE_PRODUCT_CREATE_MAX_IMAGES
      ) {
        throw new Error("Validation error. Invalid offer image selection");
      }
      images.push(field);
    }
    try {
      body = { data: JSON.parse(fields[0]) };
    } catch {
      throw new Error("Validation error. Invalid offer creation data");
    }
  } else {
    body = await c.req.json().catch(() => undefined);
  }
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !("data" in body)
  ) {
    throw new Error("Validation error. Expected a catalogue data envelope");
  }

  return { data: body.data, images };
}
