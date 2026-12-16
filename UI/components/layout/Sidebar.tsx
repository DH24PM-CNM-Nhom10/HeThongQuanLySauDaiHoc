"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { managementNavigation } from "../../lib/management-navigation";

const MOBILE_BREAKPOINT = 900;

const adminGroups = managementNavigation.admin.groups;
const officeGroups = managementNavigation.training_office.groups;

const menuStudent = [
  { href: "/home", label: "Trang chủ thông báo", icon: "🏠", page: "home" },
  { href: "/profile", label: "Hồ sơ học viên", icon: "👤", page: "profile" },
  { href: "/ho-so", label: "Nộp hồ sơ", page: "documents" },
  { href: "/grades", label: "Kết quả học tập", icon: "📝", page: "grades" },
  { href: "/schedule", label: "Thời khóa biểu", icon: "🗓️", page: "schedule" },
  {
    href: "/tien-do-hoc-tap",
    label: "Tiến độ học tập",
    icon: "📈",
    page: "progress",
  },
];

function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return window.innerWidth <= MOBILE_BREAKPOINT;
}

export default function Sidebar({ role = "admin" }: { role?: string }) {
  const pathname = usePathname();
  const isStudent = role === "student";
  const activeHref = pathname;
  const groups =
    role === "teacher"
      ? [
          {
            label: "Giảng dạy",
            items: [
              { href: "/", label: "Cổng thông tin" },
              { href: "/giang-vien/tra-cuu-diem", label: "Bảng điểm" },
            ],
          },
        ]
      : role === "training_office"
        ? officeGroups
        : role === "exam_office"
          ? managementNavigation.exam_office.groups
          : isStudent
          ? [{ label: "", items: menuStudent }]
          : adminGroups;
  const [isOpen, setIsOpen] = useState(false);

  const toggleSidebar = () => {
    const el = document.getElementById("sidebar");
    if (!el) return;
    const next = !el.classList.contains("open");
    el.classList.toggle("open", next);
    el.classList.toggle("collapsed", !next);
    setIsOpen(next);
  };

  const closeSidebar = () => {
    const el = document.getElementById("sidebar");
    if (!el) return;
    el.classList.remove("open");
    el.classList.add("collapsed");
    setIsOpen(false);
  };

  // Chỉ tự đóng sidebar khi chuyển trang trên mobile.
  // Desktop: giữ trạng thái mở (không thêm class collapsed).
  useEffect(() => {
    if (isMobileViewport()) {
      closeSidebar();
    }
  }, [pathname]);

  useEffect(() => {
    const onToggle = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail.open === "boolean") {
        setIsOpen(detail.open);
      } else {
        toggleSidebar();
      }
    };
    window.addEventListener("sidebar-toggle", onToggle);
    return () => window.removeEventListener("sidebar-toggle", onToggle);
  }, []);

  const handleNavClick = () => {
    // Overlay + auto-close chỉ cần trên mobile
    if (isMobileViewport()) {
      closeSidebar();
    }
  };

  return (
    <>
      <aside
        id="sidebar"
        className={isStudent ? "sidebar" : "sidebar sidebar-admin"}
      >
        <div className="sidebar-brand">
          <div className="brand-text">
            <strong>Đại học An Giang</strong>
            <span>
              {isStudent
                ? "AGU SĐH"
                : role === "training_office"
                  ? managementNavigation.training_office.title
                  : role === "exam_office"
                    ? managementNavigation.exam_office.title
                    : role === "admin"
                      ? managementNavigation.admin.title
                    : "Giảng viên"}
            </span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={closeSidebar}
            title="Đóng menu"
            aria-label="Đóng menu"
          >
            ‹
          </button>
        </div>

        <nav
          className="sidebar-nav"
          aria-label={
            role === "admin"
              ? "Menu quản trị hệ thống"
              : role === "training_office"
                ? "Menu Phòng đào tạo"
                : role === "exam_office"
                  ? "Menu Khảo thí"
                : "Điều hướng chính"
          }
        >
          {groups.map(({ label, items }, index) => {
            const headingId = `sidebar-group-${index}`;
            const links = (
              <ul
                className="sidebar-links"
                aria-labelledby={label ? headingId : undefined}
              >
                {items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`nav-item ${activeHref === item.href ? "active" : ""}`}
                      aria-current={
                        activeHref === item.href ? "page" : undefined
                      }
                      onClick={handleNavClick}
                    >
                      {"icon" in item && typeof item.icon === "string" && (
                        <span className="nav-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                      )}
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            );
            if (role === "training_office" && items.length > 1) {
              return (
                <details
                  key={label}
                  className="sidebar-group sidebar-section"
                  open={items.some((item) => item.href === activeHref)}
                >
                  <summary id={headingId} className="sidebar-section-heading">
                    {label}
                  </summary>
                  {links}
                </details>
              );
            }
            return (
              <div key={label} className="sidebar-group">
                {label && (
                  <h2 id={headingId} className="sidebar-group-title">
                    {label}
                  </h2>
                )}
                {links}
              </div>
            );
          })}
        </nav>
      </aside>

      <button
        type="button"
        className={`sidebar-toggle-fab ${isOpen ? "hidden" : ""}`}
        onClick={toggleSidebar}
        title="Mở menu"
        aria-label="Mở menu"
      >
        ›
      </button>

      {isOpen && <div className="sidebar-overlay" onClick={closeSidebar} />}
    </>
  );
}
