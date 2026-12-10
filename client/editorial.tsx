import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Clock3,
  ExternalLink,
  FileText,
  Search,
} from "lucide-react";
import { api, date, type Doc, type Home } from "./types";
import { Art, Empty, Intro } from "./ui";
export function PublicationArt({ d }: { d: Doc }) {
  return d.image ? (
    <img
      className="publication-picture"
      src={"/api/publication-images/" + d.image}
      alt=""
    />
  ) : (
    <Art variant={artFor(d)} />
  );
}
export const artFor = (d: Doc) =>
  /phish|threat|mail|request/i.test(d.category + " " + d.title) ? 0 : 1;
function Story({ d }: { d: Doc }) {
  return (
    <a className="reading-row" href={"#read/" + d.id}>
      <PublicationArt d={d} />
      <div>
        <small className="category">{d.category}</small>
        <h3>{d.title}</h3>
        <p>{d.summary}</p>
        <small>{date(d.publish_at)}</small>
      </div>
    </a>
  );
}
export function Library({ h, kind }: { h: Home; kind: string }) {
  const [q, Q] = useState(""),
    [cat, C] = useState("");
  const all = h.docs.filter((d) => d.kind === kind),
    list = all
      .filter(
        (d) =>
          (!cat || cat === d.category) &&
          (d.title + " " + d.summary).toLowerCase().includes(q.toLowerCase()),
      )
      .sort((a, b) => Date.parse(b.publish_at) - Date.parse(a.publish_at));
  const feature = list.find((d) => d.pinned) ?? list[0],
    picks = list.filter((d) => d.pinned),
    updates = list.filter((d) => d.revision > 1);
  return (
    <>
      <div
        className={
          "publication-mast " + (kind === "article" ? "editorial-mast" : "")
        }
      >
        <div className="overline">
          {kind === "article" ? <BookOpen size={16} /> : <FileText size={16} />}{" "}
          iSecure Hub
        </div>
        <Intro
          title={
            kind === "policy"
              ? "Policies & Guidelines"
              : kind === "article"
                ? "Knowledge Hub"
                : "Announcements"
          }
          desc={
            kind === "article"
              ? "Security insights and practical guidance from your awareness team."
              : undefined
          }
        />
      </div>
      <div className="publication-filters">
        <label className="searchbox">
          <Search size={17} />
          <input
            aria-label="Search publications"
            placeholder="Search publications"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <label className="inline-select">
          Browse by category{" "}
          <select value={cat} onChange={(e) => C(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(all.map((d) => d.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {kind === "article" && feature ? (
        <>
          <a className="featured-story" href={"#read/" + feature.id}>
            <PublicationArt d={feature} />
            <div>
              <small className="category">
                Featured article · {feature.category}
              </small>
              <h2>{feature.title}</h2>
              <p>{feature.summary}</p>
              <small>
                {feature.owner_name} · {date(feature.publish_at)}
              </small>
            </div>
          </a>
          <div className="home-columns">
            <section>
              <div className="section-head">
                <h2>Latest articles</h2>
              </div>
              {list
                .filter((d) => d.id !== feature.id)
                .map((d) => (
                  <Story key={d.id} d={d} />
                ))}
              {list.length === 1 && (
                <p className="subtle-block">
                  The featured story is the latest publication.
                </p>
              )}
            </section>
            <div className="editorial-rail">
              {[
                ["Editor’s picks", picks],
                ["Recently updated", updates],
              ].map(([title, docs]) => (
                <section key={String(title)}>
                  <h3>{String(title)}</h3>
                  {(docs as Doc[]).length ? (
                    (docs as Doc[]).map((d) => (
                      <a className="result" href={"#read/" + d.id} key={d.id}>
                        {d.title}
                        <small>
                          {d.category} · v{d.revision}
                        </small>
                      </a>
                    ))
                  ) : (
                    <p>
                      {title === "Recently updated"
                        ? "No revised articles in this selection."
                        : "No curated picks in this selection."}
                    </p>
                  )}
                </section>
              ))}
            </div>
          </div>
        </>
      ) : (
        list.map((d) => (
          <a className="policy-row" key={d.id} href={"#read/" + d.id}>
            <div className="square">
              <FileText />
            </div>
            <div>
              <small className="category">{d.category}</small>
              <h3>{d.title}</h3>
              <p>{d.summary}</p>
              <small>
                {d.owner_name} · v{d.revision} · {date(d.publish_at)}
                {d.needs_ack
                  ? d.acknowledged
                    ? " · Acknowledged"
                    : " · Acknowledgment due"
                  : ""}
              </small>
            </div>
          </a>
        ))
      )}
      {!list.length && <Empty>No matching publications.</Empty>}
    </>
  );
}
function Body({ text }: { text: string }) {
  return (
    <div className="article-body">
      {text.split(/\r?\n\s*\r?\n/).map((block, i) => {
        const lines = block.split(/\r?\n/);
        if (lines.every((l) => /^[-*] /.test(l)))
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{l.slice(2)}</li>
              ))}
            </ul>
          );
        return (
          <section key={i}>
            {lines.map((line, j) =>
              /^#{1,3} /.test(line) ? (
                <h2 key={j}>{line.replace(/^#{1,3} /, "")}</h2>
              ) : line.startsWith("> ") ? (
                <blockquote key={j}>{line.slice(2)}</blockquote>
              ) : (
                <p key={j}>{line}</p>
              ),
            )}
          </section>
        );
      })}
    </div>
  );
}
export function Reader({
  id,
  reload,
  h,
}: {
  id: string;
  reload: () => Promise<void>;
  h: Home;
}) {
  const [d, D] = useState<Doc | null>(null),
    [err, E] = useState("");
  useEffect(() => {
    let active = true;
    api<Doc>("/api/content/" + id)
      .then((v) => {
        if (active) D(v);
      })
      .catch((e) => {
        if (active) E(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!d) return <p role="status">{err || "Loading publication…"}</p>;
  const article = d.kind === "article",
    related = h.docs
      .filter((v) => v.kind === "article" && v.id !== d.id)
      .sort(
        (a, b) =>
          Number(b.category === d.category) - Number(a.category === d.category),
      )
      .slice(0, 3);
  return (
    <article className="reading-page">
      <a
        className="back"
        href={
          article ? "#knowledge" : d.kind === "policy" ? "#policies" : "#home"
        }
      >
        <ArrowLeft size={15} />
        {article
          ? "Knowledge Hub"
          : d.kind === "policy"
            ? "Policies & Guidelines"
            : "Home"}
      </a>
      <div className="overline">{d.category}</div>
      <Intro title={d.title} desc={d.summary} />
      <p className="reading-byline">
        {d.owner_name} · {date(d.publish_at)} ·{" "}
        {Math.max(1, Math.ceil((d.body ?? "").split(/\s+/).length / 200))} min
        read
      </p>
      {article && <PublicationArt d={d} />}
      <small>
        Version {d.revision} · {d.classification}
      </small>
      <Body text={d.body ?? ""} />
      {d.reference && (
        <a
          className="button"
          href={d.reference}
          target="_blank"
          rel="noreferrer"
        >
          Open approved reference <ExternalLink size={14} />
        </a>
      )}
      {d.needs_ack && (
        <button
          className="primary"
          disabled={d.acknowledged}
          onClick={async () => {
            try {
              await api("/api/content/" + id + "/acknowledge", {});
              D({ ...d, acknowledged: true });
              await reload();
            } catch (e) {
              E((e as Error).message);
            }
          }}
        >
          {d.acknowledged
            ? "Acknowledgment recorded"
            : "I acknowledge this version"}
        </button>
      )}
      {err && <p role="alert">{err}</p>}
      {article && !!related.length && (
        <section>
          <div className="section-head">
            <h2>Related reading</h2>
          </div>
          {related.map((v) => (
            <Story d={v} key={v.id} />
          ))}
        </section>
      )}
    </article>
  );
}
