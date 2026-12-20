/** Run owned fixture cleanups in dependency order, including after a partial setup. */
export async function cleanScenarioRecords(
  tasks: Array<() => Promise<unknown>>,
) {
  const failures: unknown[] = [];
  for (const task of tasks.splice(0)) {
    try {
      await task();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Scenario record cleanup failed");
}
