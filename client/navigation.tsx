import { useState } from "react";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Menu,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Brand, Modal } from "./ui";
import type { Home } from "./types";
export const nav = [
  ["home", "Home"],
  ["training", "My Training"],
  ["assessments", "Assessments"],
  ["knowledge", "Knowledge Hub"],
  ["policies", "Policies & Guidelines"],
  ["announcements", "Announcements"],
  ["achievements", "My Achievements"],
  ["help", "Help & Security Reporting"],
] as const;
const adminNav = [
  ["analytics", "Analytics"],
  ["admin/training", "Training Management"],
  ["admin/content", "Content Management"],
  ["admin/reporting", "Employee Reporting"],
  ["admin/settings", "Administration settings"],
] as const;
export function Navigation({
  h,
  path,
  panel,
}: {
  h: Home;
  path: string;
  panel: (p: string) => void;
}) {
  const [menu, M] = useState<"more" | "all" | null>(null),
    isAdmin = h.person.roles.includes("admin"),
    privileged = isAdmin || h.person.roles.includes("auditor");
  const link = ([key, title]: readonly [string, string]) => (
    <a
      href={"#" + key}
      onClick={() => M(null)}
      aria-current={path === key ? "page" : undefined}
      key={key}
    >
      {title}
    </a>
  );
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="wordmark" href="#home">
          <Brand />
        </a>
        <nav aria-label="Main navigation" className="desk-nav">
          {nav.slice(0, 4).map(link)}
          <button
            className="more-button"
            aria-haspopup="dialog"
            aria-expanded={menu === "more"}
            onClick={() => M("more")}
          >
            More <ChevronDown size={14} />
          </button>
        </nav>
        <div className="header-tools">
          {privileged && (
            <a
              href="#admin"
              className="admin-shortcut"
              aria-label="Administration"
            >
              <SlidersHorizontal size={17} />
              <span>Administration</span>
            </a>
          )}
          <button
            className="icon"
            aria-label="Search workspace"
            onClick={() => panel("Search workspace")}
          >
            <Search size={19} />
          </button>
          <button
            className="icon"
            aria-label="Notifications"
            onClick={() => panel("Notifications")}
          >
            <Bell size={19} />
          </button>
          <button
            className="avatar"
            aria-label="Account menu"
            onClick={() => panel("Account")}
          >
            {h.person.name
              .split(" ")
              .map((s) => s[0])
              .join("")}
          </button>
          <button
            className="icon mobile-toggle"
            aria-label="Toggle navigation"
            aria-haspopup="dialog"
            onClick={() => M("all")}
          >
            <Menu size={20} />
          </button>
        </div>
      </div>
      {menu && (
        <Modal
          title={menu === "all" ? "Navigation" : "More"}
          close={() => M(null)}
        >
          <nav className="link-menu" aria-label="Additional navigation">
            {(menu === "all" ? nav : nav.slice(4)).map(link)}
            {privileged && (
              <>
                <h3>Administration</h3>
                {adminNav
                  .filter(
                    ([key]) =>
                      isAdmin ||
                      key === "analytics" ||
                      key === "admin/reporting",
                  )
                  .map(link)}
              </>
            )}
            {link(["settings", "Settings"])}
          </nav>
        </Modal>
      )}
    </header>
  );
}
