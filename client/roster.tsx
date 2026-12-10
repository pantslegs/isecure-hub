import { useState } from "react";
import { api } from "./types";
import { Modal } from "./ui";
export function Roster({
  people,
  departments,
  system,
  refresh,
}: {
  people: {
    id: string;
    name: string;
    department: string;
    active: boolean;
    roles?: string[];
  }[];
  departments: { id: string; name: string }[];
  system: boolean;
  refresh: () => Promise<void>;
}) {
  const [selected, S] = useState(""),
    [mode, M] = useState(""),
    [err, E] = useState(""),
    [filter, F] = useState("");
  const person = people.find((p) => p.id === selected);
  function open(v: string, id = "") {
    E("");
    M(v);
    S(id);
  }
  async function save(fn: () => Promise<unknown>) {
    E("");
    try {
      await fn();
      await refresh();
      M("");
    } catch (e) {
      E((e as Error).message);
    }
  }
  return (
    <>
      <div className="section-head">
        <h2>{system ? "Role assignments" : "Employee roster"}</h2>
        {!system && (
          <div className="actions">
            <button onClick={() => open("Add department")}>
              Add department
            </button>
            <button onClick={() => open("Add employee")}>Add employee</button>
          </div>
        )}
      </div>
      <label className="dept-filter">
        Department
        <select value={filter} onChange={(e) => F(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => (
            <option value={d.id} key={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <div className="stack">
        {people
          .filter((p) => !filter || p.department === filter)
          .map((p) => (
            <div className="card listrow" key={p.id}>
              <span>
                <strong>{p.name}</strong>
                <small>
                  {p.active ? "Active" : "Inactive"} ·{" "}
                  {departments.find((d) => d.id === p.department)?.name}
                  {system ? " · " + (p.roles?.join(", ") || "Employee") : ""}
                </small>
              </span>
              {system ? (
                <button onClick={() => open("Edit privileges", p.id)}>
                  Edit privileges
                </button>
              ) : (
                <button onClick={() => open("Change eligibility", p.id)}>
                  {p.active ? "Deactivate" : "Activate"}
                </button>
              )}
            </div>
          ))}
      </div>
      {mode && (
        <Modal title={mode} close={() => M("")}>
          {err && <p role="alert">{err}</p>}
          {mode === "Add department" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                save(() =>
                  api("/api/admin/department", { name: f.get("name") }),
                );
              }}
            >
              <label>
                Department name
                <input name="name" required />
              </label>
              <button>Save department</button>
            </form>
          ) : mode === "Add employee" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                save(() => api("/api/admin/people", Object.fromEntries(f)));
              }}
            >
              <label>
                Employee name
                <input name="name" required />
              </label>
              <label>
                Corporate email (optional)
                <input type="email" name="email" />
              </label>
              <label>
                Tenant object ID
                <input name="oid" required />
              </label>
              <label>
                Department
                <select name="department" required>
                  {departments.map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <button>Save employee</button>
            </form>
          ) : mode === "Edit privileges" && person ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                save(() =>
                  api("/api/admin/people/" + selected + "/roles", {
                    roles: f.getAll("roles"),
                    approval: f.get("approval"),
                  }),
                );
              }}
            >
              <p>
                Explicit privileged assignments for {person.name}. Saving
                revokes current sessions.
              </p>
              {["admin", "auditor"].map((r) => (
                <label className="choice" key={r}>
                  <input
                    type="checkbox"
                    name="roles"
                    value={r}
                    defaultChecked={person.roles?.includes(r)}
                  />
                  {r}
                </label>
              ))}
              <label>
                Approval record reference
                <input name="approval" required minLength={3} />
              </label>
              <button>Save approved privileges</button>
            </form>
          ) : (
            person && (
              <>
                <p>
                  Confirm the change to {person.name}’s eligibility. Current
                  sessions will be revoked.
                </p>
                <button
                  onClick={() =>
                    save(() =>
                      api("/api/admin/people/" + selected + "/status", {
                        active: !person.active,
                      }),
                    )
                  }
                >
                  Confirm change
                </button>
              </>
            )
          )}
        </Modal>
      )}
    </>
  );
}
