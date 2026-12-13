import type { contentSignals as singlepage } from "./singlepage";

// Set a signal to null to omit it from robots.txt.
export const contentSignals: Partial<typeof singlepage> = {};
