import { execFileSync } from "node:child_process";

/** Run Python code with Arc installed. ARC_PYTHON is for computers without uv: the full path of that Python. */
export function python(code: string, ...args: string[]): string {
  const [run, ...first] = process.env.ARC_PYTHON ? [process.env.ARC_PYTHON] : ["uv", "run", "python"];
  return execFileSync(run, [...first, "-c", code, ...args], { cwd: "..", encoding: "utf8", stdio: "pipe", maxBuffer: 1 << 26, env: { ...process.env, PYTHONUTF8: "1" } });
}
