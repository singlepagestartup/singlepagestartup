export const websiteArgs = {
  children: (
    <div className="mx-auto max-w-7xl p-6">
      <h1 className="text-3xl font-semibold">Page content</h1>
    </div>
  ),
  footer: "compact",
  signedIn: false,
} as const;
export const websiteControls = {
  signedIn: { control: "boolean" },
  footer: { control: "select", options: ["compact", "default"] },
} as const;
