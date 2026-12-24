describe("API request budgets", () => {
  const keys = [
    "API_RATE_LIMIT_BURST_PER_ADDRESS",
    "API_RATE_LIMIT_MINUTE_PER_ADDRESS",
    "API_RATE_LIMIT_BURST_PER_SUBJECT",
    "API_RATE_LIMIT_MINUTE_PER_SUBJECT",
  ] as const;

  function settings(overrides: Record<string, string>) {
    const env = { ...process.env };
    delete env.RBAC_RATE_LIMIT_ENABLED;
    for (const key of keys) delete env[key];
    jest.replaceProperty(process, "env", { ...env, ...overrides });
    let result!: typeof import("./rbac");
    jest.isolateModules(() => {
      result = jest.requireActual("./rbac");
    });
    return result;
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps write and authentication limits enabled when settings are absent or blank", () => {
    for (const config of [
      settings({}),
      settings(Object.fromEntries(keys.map((key) => [key, " "]))),
    ]) {
      expect(config.RBAC_RATE_LIMIT_ENABLED).toBe(true);
      expect(keys.map((key) => config[key])).toEqual([
        100000, 600000, 20000, 120000,
      ]);
    }
  });

  it.each(keys)("allows projects to tune %s independently", (key) => {
    const config = settings({ [key]: "75" });
    expect(config[key]).toBe(75);
    expect(keys.filter((k) => k !== key).every((k) => config[k] > 75)).toBe(
      true,
    );
  });
});
