export function browserSteps(singlepage, startup) {
  if (
    startup?.version !== 1 ||
    !startup.steps ||
    typeof startup.steps !== "object" ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(startup.steps))
  ) {
    throw new Error(
      "Expected Startup browser steps version 1 and a steps object",
    );
  }

  for (const key of Object.keys(startup)) {
    if (key !== "version" && key !== "steps") {
      throw new Error("Unknown Startup browser setting: " + key);
    }
  }

  for (const [name, step] of Object.entries(startup.steps)) {
    if (!Object.hasOwn(singlepage, name) || typeof step !== "function") {
      throw new Error("Invalid Startup browser step: " + name);
    }
  }

  console.info(
    "Browser steps (Startup):",
    Object.keys(startup.steps).join(", ") || "none",
    "· all others use Singlepage",
  );
  return Object.freeze({ ...singlepage, ...startup.steps });
}
