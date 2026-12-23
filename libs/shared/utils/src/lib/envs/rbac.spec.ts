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

  it("keeps authentication guards active without API budgets", () => {
    const config = settings({});
    expect(config.API_RATE_LIMIT_CONFIGURED).toBe(false);
    expect(config.RBAC_RATE_LIMIT_ENABLED).toBe(true);
  });

  it("treats blank deployer values as unset", () => {
    const config = settings(Object.fromEntries(keys.map((key) => [key, " "])));
    expect(config.API_RATE_LIMIT_CONFIGURED).toBe(false);
  });

  it.each(keys)("keeps all windows active when a project sets %s", (key) => {
    const config = settings({ [key]: "75" });
    expect(config.API_RATE_LIMIT_CONFIGURED).toBe(true);
    expect(config[key]).toBe(75);
  });
});
