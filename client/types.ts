export interface Assignment {
  id: string;
  version: string;
  title: string;
  due: string;
  revision: number;
  started: string | null;
  completed: string | null;
  modules: number;
  passed_modules: number;
  lessons: number;
  finished_lessons: number;
  pass: number;
  watch: number;
  tries: number;
  cooldown: number;
  kind: "course" | "assessment";
}
export interface Doc {
 image?:string|null;
  id: string;
  kind: string;
  title: string;
  summary: string;
  category: string;
  owner_name: string;
  revision: number;
  classification: string;
  publish_at: string;
  pinned: boolean;
  needs_ack: boolean;
  acknowledged: boolean;
  body?: string;
  reference?: string;
  status?: string;
}
export interface Cert {
  id: string;
  holder: string;
  title: string;
  revision: number;
  score: string;
  issued: string;
}
export interface Home {
  brand: string;
  person: {
    id: string;
    department: string | null;
    email: string | null;
    name: string;
    roles: string[];
  };
  local: boolean;
  enrollments: Assignment[];
  docs: Doc[];
  certificates: Cert[];
  lighthouse: string | null;
}
export interface Lesson {
  id: string;
  title: string;
  seconds: number;
  watched: number;
  completed: boolean;
}
export interface Module {
  id: string;
  title: string;
  overview: string;
  position: number;
  unlocked: boolean;
  passed: boolean;
  question_count: number;
  lessons: Lesson[];
}
export interface Detail {
  assignment: Assignment;
  modules: Module[];
  attempts: {
    id: string;
    scope: string;
    submitted: string | null;
    score: string;
    passed: boolean;
  }[];
}
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) {
    const v = await res.json().catch(() => ({}));
    if (res.status === 401) window.dispatchEvent(new Event("expired"));
    throw new ApiError(v.error ?? "Request failed.", res.status);
  }
  return res.json();
}
export const date = (iso: string) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(iso));
export const go = (path: string) => {
  window.location.hash = path;
};
export const progress = (a: Assignment) =>
  a.completed
    ? 100
    : Math.floor(
        ((a.finished_lessons + a.passed_modules) * 100) /
          (a.lessons + a.modules + 1),
      );
