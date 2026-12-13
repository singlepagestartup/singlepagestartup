export function safeHref(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    !value ||
    /[\s\u0000-\u0020\u007f\\]/u.test(value) ||
    value.startsWith("//")
  ) {
    return undefined;
  }
  try {
    const url = new URL(value, "https://relative.invalid");
    if (
      ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    ) {
      return value;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function isPublicMarkdownImageSource(value: string): boolean {
  return (
    value.length <= 2048 &&
    (value.startsWith("/") || /^https?:\/\//i.test(value)) &&
    !/[?#]/u.test(value) &&
    safeHref(value) !== undefined
  );
}
