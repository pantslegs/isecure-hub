import { useState, useRef } from "react";
import { api, type Doc } from "./types";
export type Revision = Doc & {
  edit_version: number;
  saved_at: string;
  department: string | null;
  expires: string | null;
};
export function PublicationEditor({
  source,
  departments,
  saved,
  dirty,
  discard,
}: {
  source?: Revision;
  departments: { id: string; name: string }[];
  saved: () => Promise<void>;
  dirty: (v: boolean) => void;
  discard: () => void;
}) {
  const existing = source?.status === "Draft";
  const [id, I] = useState(existing ? source.id : undefined),
    [version, V] = useState(existing ? source.edit_version : undefined),
    [stamp, T] = useState(source?.saved_at ?? ""),
    [message, M] = useState(""),
    [busy, B] = useState(false),
    [preview, P] = useState(false);
  const [kind, K] = useState(source?.kind ?? "article");
  const form = useRef<HTMLFormElement>(null);
  function values() {
    const f = new FormData(form.current!);
    return {
      kind: f.get("kind"),
      title: f.get("title"),
      summary: f.get("summary"),
      body: f.get("body"),
      category: f.get("category"),
      owner_name: f.get("owner_name"),
      classification: f.get("classification"),
      department: f.get("department") || null,
      reference: f.get("reference") || null,
      expires: f.get("expires")
        ? new Date(String(f.get("expires")) + ":00+08:00").toISOString()
        : null,
      pinned: f.has("pinned"),
      needs_ack: f.has("needs_ack"),
      previous: !id ? source?.id : undefined,
      id,
      edit_version: version,
    };
  }
  async function save() {
    B(true);
    M("");
    try {
      const r = await api<{
        id: string;
        edit_version: number;
        saved_at: string;
      }>("/api/admin/content", values());
      I(r.id);
      V(r.edit_version);
      T(r.saved_at);
      dirty(false);
      M("Draft saved.");
      await saved();
      return r.id;
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <form
      ref={form}
      onChange={() => {
        dirty(true);
        P(false);
        M("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label>
        Type
        <select name="kind" value={kind} onChange={(e) => K(e.target.value)}>
          {(id || source
            ? [kind]
            : ["article", "policy", "announcement", "tip"]
          ).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {(["title", "summary", "category", "owner_name"] as const).map((k) => (
        <label key={k}>
          {
            {
              title: "Title",
              summary: "Summary",
              category: "Category",
              owner_name: "Document owner",
            }[k]
          }
          <input name={k} defaultValue={source?.[k] ?? ""} />
        </label>
      ))}
      <label>
        Body
        <textarea rows={8} name="body" defaultValue={source?.body} />
      </label>
      <label>
        Classification
        <select
          name="classification"
          defaultValue={source?.classification ?? "Internal"}
        >
          {["Internal", "Public", "Confidential", "Restricted"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Audience
        <select name="department" defaultValue={source?.department ?? ""}>
          <option value="">All employees</option>
          {departments.map((d) => (
            <option value={d.id} key={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Approved reference URL
        <input name="reference" defaultValue={source?.reference ?? ""} />
      </label>
      <label>
        Expires (Manila, optional)
        <input
          type="datetime-local"
          name="expires"
          defaultValue={
            source?.expires
              ? new Date(Date.parse(source.expires) + 28800000)
                  .toISOString()
                  .slice(0, 16)
              : ""
          }
        />
      </label>
      <label className="choice">
        <input name="pinned" type="checkbox" defaultChecked={source?.pinned} />
        Feature this publication
      </label>
      <label className="choice">
        <input
          name="needs_ack"
          type="checkbox"
          defaultChecked={source?.needs_ack}
        />
        Require policy acknowledgment
      </label>
      <div className="actions">
        <button disabled={busy} className="primary">
          {busy ? "Saving…" : "Save draft"}
        </button>
        <button type="button" onClick={() => P(!preview)}>
          Preview
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            const key = await save();
            if (key)
              try {
                await api("/api/admin/content/" + key + "/state", {
                  action: "submit",
                });
                await saved();
                discard();
              } catch (e) {
                M((e as Error).message);
              }
          }}
        >
          Submit for review
        </button>
        <button type="button" onClick={discard}>
          Discard changes
        </button>
      </div>
      {stamp && <small>Last saved {new Date(stamp).toLocaleString()}</small>}
      <p role="status">{message}</p>
      {preview && (
        <article>
          <h2>{String(values().title || "Untitled draft")}</h2>
          <p>{String(values().summary)}</p>
          <div className="prose">{String(values().body)}</div>
        </article>
      )}
    </form>
  );
}
