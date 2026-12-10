import { randomInt } from "node:crypto";
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function check(
  condition: unknown,
  status: number,
  message: string,
): asserts condition {
  if (!condition) throw new Problem(status, message);
}
export type Role = "editor" | "trainer" | "compliance" | "system" | "auditor";
export const rights = {
  author: ["editor", "compliance"],
  publish: ["compliance"],
  train: ["trainer", "compliance"],
  report: ["compliance", "auditor"],
  roster: ["compliance"],
  settings: ["system"],
  audit: ["system", "compliance", "auditor"],
} satisfies Record<string, Role[]>;
export type Right = keyof typeof rights;
export function allowed(roles: Role[], right: Right) {
  return roles.some((r) => (rights[right] as Role[]).includes(r));
}
export function shuffle<T>(items: T[]) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function grade(correct: number, total: number, threshold: number) {
  check(total > 0, 409, "This assessment has no questions.");
  return {
    score: Math.round((correct * 10000) / total) / 100,
    passed: correct * 100 >= threshold * total,
  };
}
export function credit(
  watched: number,
  position: number,
  elapsed: number,
  duration: number,
) {
  // Only extend the continuous watched prefix at a plausible, server-timed rate.
  const delta = position - watched;
  return delta > 0 && delta <= Math.min(16, elapsed * 1.1)
    ? Math.min(position, duration)
    : watched;
}
export function safeLink(value: string, hosts: string[]) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Problem(400, "Enter an approved HTTPS address.");
  }
  check(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      hosts.includes(url.hostname),
    400,
    "Use a configured, approved HTTPS host.",
  );
  return url.href;
}
export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const s = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + s.replaceAll('"', '""') + '"';
}
