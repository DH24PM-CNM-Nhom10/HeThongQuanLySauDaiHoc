"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SessionContext } from "./SessionContext";
import type { SessionUser } from "../../lib/session-client";
import { verifySession } from "../../lib/session-client";
import Sidebar from "../layout/Sidebar";
import Header from "../layout/Header";
import Footer from "../layout/Footer";

const publicRoutes = new Set([
  "/",
  "/home",
  "/login",
  "/thong-bao",
  "/chuong-trinh-dao-tao",
  "/lien-he",
  "/gioi-thieu",
  "/giang-vien/thong-tin",
  "/giang-vien/tra-cuu-diem",
  "/giang-vien/thoi-khoa-bieu",
]);
const isPublicRoute = (path: string) => publicRoutes.has(path) || /^\/thong-bao\/[1-9]\d*$/.test(path) ||
  /^\/thong-bao\/tep\/[a-f0-9-]{36}$/.test(path);
const studentRoutes = ["/profile", "/grades", "/schedule", "/tien-do-hoc-tap"];
const isStudentRoute = (path: string) =>
  studentRoutes.includes(path) ||
  path === "/ho-so" ||
  path.startsWith("/ho-so/");
const officeRoutes = [
  "/students",
  "/teachers",
  "/assignment",
  "/schedule",
  "/thesis",
  "/kiem-tra-van-bang",
];
const adminRoutes = ["/admin", "/admin/tai-khoan", "/admin/nhat-ky"];
const legacyOffice: Record<string, string> = {
  "/admin/danh-muc": "/phong-dao-tao/danh-muc",
  "/admin/thong-bao": "/phong-dao-tao/thong-bao",
  "/admin/thong-ke-diem": "/phong-dao-tao",
  "/admin/diem": "/phong-dao-tao",
};
function destination(path: string, role?: SessionUser["role"]): string | null {
  if (isPublicRoute(path)) return null;
  if (!role) return "/";
  if (path === "/doi-mat-khau") return null;
  if (role === "admin") return adminRoutes.includes(path) ? null : "/admin";
  if (role === "training_office")
    return (
      legacyOffice[path] ||
      (officeRoutes.includes(path) ||
      path === "/phong-dao-tao" ||
      path.startsWith("/phong-dao-tao/")
        ? null
        : "/phong-dao-tao")
    );
  if (role === "exam_office") return path === "/khao-thi" ? null : "/khao-thi";
  if (role === "student") return isStudentRoute(path) ? null : "/home";
  return path === "/giang-vien"
    ? "/giang-vien/thong-tin"
    : "/giang-vien/tra-cuu-diem";
}

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const withSession = (content: React.ReactNode) => (
    <SessionContext.Provider value={{ user, loading, error: sessionError }}>
      {content}
    </SessionContext.Provider>
  );

  useEffect(() => {
    let cancelled = false;
    let check = 0;
    const verify = async () => {
      const currentCheck = ++check;
      let session: SessionUser | null = null;
      try {
        session = await verifySession();
      } catch (error) {
        if (!cancelled && currentCheck === check) {
          setSessionError(
            error instanceof Error
              ? error.message
              : "Không kiểm tra được phiên đăng nhập.",
          );
          setLoading(false);
        }
        return;
      }
      if (cancelled || currentCheck !== check) return;
      setUser(session);
      setSessionError("");
      setLoading(false);

      if (session?.mustChangePassword && pathname !== "/doi-mat-khau") {
        router.replace("/doi-mat-khau");
        return;
      }
      if (session && pathname === "/doi-mat-khau" && !session.mustChangePassword) {
        router.replace(
          session?.role === "admin"
            ? "/admin"
            : session?.role === "training_office"
              ? "/phong-dao-tao"
              : session?.role === "exam_office"
                ? "/khao-thi"
              : session?.role === "teacher"
                ? "/giang-vien/thong-tin"
                : "/profile",
        );
        return;
      }
      if (pathname === "/login" && session) {
        router.replace(
          session.role === "admin"
            ? "/admin"
            : session.role === "training_office"
              ? "/phong-dao-tao"
              : session.role === "exam_office"
                ? "/khao-thi"
              : "/",
        );
        return;
      }
      const target = destination(pathname, session?.role);
      if (target) router.replace(target);
    };
    // Navigation verifies the session in the background so the existing shell
    // (including sidebar scroll/collapse state) stays mounted.
    void verify();
    const onAuthChanged = () => {
      setLoading(true);
      setSessionError("");
      setUser(null);
      void verify();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "currentUser" || event.key === null) onAuthChanged();
    };
    window.addEventListener("agu-auth-changed", onAuthChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("agu-auth-changed", onAuthChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [pathname, router]);

  if (isPublicRoute(pathname)) return withSession(children);
  const blocked = !!destination(pathname, user?.role);
  if (sessionError && !user)
    return withSession(
      <div role="alert" style={{ padding: 32 }}>
        {sessionError}{" "}
        <button
          onClick={() => window.dispatchEvent(new Event("agu-auth-changed"))}
        >
          Thử lại
        </button>
      </div>,
    );
  if (loading || blocked)
    return withSession(
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f8fafc",
          color: "#64748b",
        }}
      >
        Đang kiểm tra quyền truy cập hệ thống...
      </div>,
    );

  if (pathname === "/doi-mat-khau" && user)
    return withSession(children);
  // Học viên dùng cổng thông tin riêng. Phòng đào tạo dùng bố cục quản lý.
  if (user?.role === "student" && isStudentRoute(pathname))
    return withSession(children);
  return withSession(
    <div className="app-layout management-layout">
      <Sidebar role={user.role || "student"} />
      <div className="main-wrapper">
        <Header />
        <main className="main-content">
          {children}
        </main>
        <Footer />
      </div>
    </div>,
  );
}
