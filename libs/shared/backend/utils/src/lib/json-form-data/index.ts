/** JSON.parse errors can include the submitted value, including credentials. */
export function parseJsonFormData(value: unknown) {
  if (typeof value !== "string") {
    throw new Error(
      "Validation error. Expected a JSON string in the data field",
    );
  }
  try {
    return JSON.parse(value);
  } catch {
    throw new Error("Validation error. Invalid JSON in body");
  }
}
