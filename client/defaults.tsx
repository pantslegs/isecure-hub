import { useEffect, useState } from "react";
import { api } from "./types";
type Defaults = {
  pass: number;
  watch: number;
  tries: number;
  review: string;
  brand: string;
};
export function OrganizationDefaults() {
  const [v, V] = useState<Defaults | null>(null),
    [message, M] = useState("");
  useEffect(() => {
    api<Defaults>("/api/admin/defaults")
      .then(V)
      .catch((e) => M(e.message));
  }, []);
  return (
    <section className="card text-card">
      <h2>Organization and publication settings</h2>
      {v && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              V(await api<Defaults>("/api/admin/defaults", v));
              M("Settings saved.");
            } catch (e) {
              M((e as Error).message);
            }
          }}
        >
          <label>
            Organization name
            <input
              required
              value={v.brand}
              onChange={(e) => V({ ...v, brand: e.target.value })}
            />
          </label>
          <label>
            Publication approval
            <select
              value={v.review}
              onChange={(e) => V({ ...v, review: e.target.value })}
            >
              <option value="independent">
                Independent administrator review
              </option>
              <option value="single-admin">Allow author approval</option>
            </select>
          </label>
          {(["pass", "watch", "tries"] as const).map((k) => (
            <label key={k}>
              {
                {
                  pass: "Default passing percentage",
                  watch: "Default watch percentage",
                  tries: "Default attempt limit",
                }[k]
              }
              <input
                required
                type="number"
                min="1"
                max="100"
                value={v[k]}
                onChange={(e) => V({ ...v, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <button>Save settings</button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
