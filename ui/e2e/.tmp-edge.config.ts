import base from "./playwright.config";
export default { ...base, workers: 2, fullyParallel: true, timeout: 120000, retries: 0, reporter: "list", expect: { timeout: 20000 }, use: { ...base.use, channel: "msedge", actionTimeout: 20000 } };
