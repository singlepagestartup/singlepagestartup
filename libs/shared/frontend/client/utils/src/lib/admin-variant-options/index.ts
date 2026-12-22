/** Keep the saved variant visible even when the SDK offers fewer choices for new records. */
export function getAdminVariantOptions(
  variants: readonly string[],
  saved?: string | null,
): [string, string][] {
  const choices = new Set(variants);
  if (saved) choices.add(saved);
  return Array.from(choices, (value) => [value, value]);
}
