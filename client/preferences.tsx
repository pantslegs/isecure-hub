import { useEffect, useState } from "react";
import { Bell, Eye, Palette, UserRound, SlidersHorizontal } from "lucide-react";
import type { Home } from "./types";
import { Intro } from "./ui";
interface Prefs {
  training: boolean;
  announcements: boolean;
  motion: boolean;
}
export function usePrefs(id?: string) {
  const key = "isecure-display-" + (id ?? "guest");
  const defaults = { training: true, announcements: true, motion: false };
  const read = (): Prefs => {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
    } catch {
      return defaults;
    }
  };
  const [prefs, P] = useState<Prefs>(read);
  useEffect(() => {
    P(read());
  }, [key]);
  useEffect(() => {
    document.documentElement.dataset.motion = prefs.motion
      ? "reduce"
      : "system";
  }, [prefs.motion]);
  return [
    prefs,
    (v: Prefs) => {
      P(v);
      localStorage.setItem(key, JSON.stringify(v));
    },
  ] as const;
}
export function Settings({
  h,
  prefs,
  save,
  theme,
  T,
}: {
  h: Home;
  prefs: Prefs;
  save: (p: Prefs) => void;
  theme: string;
  T: (v: string) => void;
}) {
  const person = h.person as typeof h.person & {
    email?: string | null;
    department?: string | null;
  };
  return (
    <>
      <Intro
        title="Settings"
        desc="Manage your workspace appearance and notification preferences."
      />
      <section className="settings-section">
        <h2>
          <UserRound /> Profile
        </h2>
        <dl>
          {[
            ["Display name", person.name],
            ["Corporate email", person.email ?? "Unavailable in roster"],
            ["Department", person.department ?? "Unassigned"],
            [
              "Application role",
              person.roles.includes("admin")
                ? "Administrator"
                : person.roles.includes("auditor")
                  ? "Reporting viewer"
                  : "Employee",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="settings-section">
        <h2>
          <Palette /> Appearance
        </h2>
        <label>
          Color theme
          <select value={theme} onChange={(e) => T(e.target.value)}>
            <option value="system">System default</option>
            <option value="light">Light mode</option>
            <option value="dark">Dark mode</option>
          </select>
        </label>
      </section>
      <section className="settings-section">
        <h2>
          <Bell /> Notifications
        </h2>
        <div>
          <p>
            Choose which reminders appear in your notification center on this
            browser.
          </p>
          <label className="choice">
            <input
              type="checkbox"
              checked={prefs.training}
              onChange={(e) => save({ ...prefs, training: e.target.checked })}
            />
            Training and assessment reminders
          </label>
          <label className="choice">
            <input
              type="checkbox"
              checked={prefs.announcements}
              onChange={(e) =>
                save({ ...prefs, announcements: e.target.checked })
              }
            />
            Security announcements
          </label>
        </div>
      </section>
      <section className="settings-section">
        <h2>
          <Eye /> Accessibility
        </h2>
        <label className="choice">
          <input
            type="checkbox"
            checked={prefs.motion}
            onChange={(e) => save({ ...prefs, motion: e.target.checked })}
          />
          Reduce motion in this workspace
        </label>
      </section>
      {person.roles.includes("admin") && (
        <section className="settings-section">
          <h2>
            <SlidersHorizontal /> Administration
          </h2>
          <div>
            <a href="#admin/settings">Application settings</a>
            <p>
              <a href="#admin/roles">Manage authorized access</a>
            </p>
          </div>
        </section>
      )}
    </>
  );
}
