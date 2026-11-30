"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { verifySession } from "../../lib/session-client";
import Sidebar from "../layout/Sidebar";
import Header from "../layout/Header";
import Footer from "../layout/Footer";

type SessionUser = { role?: "admin" | "student" | "teacher" | "training_office"; hoTen?: string; maHocVien?: string; teacherId?: string; username?: string; mustChangePassword?: boolean };
const publicRoutes = new Set(["/", "/home", "/login", "/thong-bao", "/chuong-trinh-dao-tao", "/lien-he", "/gioi-thieu", "/giang-vien/thong-tin", "/giang-vien/tra-cuu-diem", "/giang-vien/thoi-khoa-bieu"]);
const studentRoutes = ["/profile", "/grades", "/schedule", "/tien-do-hoc-tap"];
const officeRoutes = ["/students", "/teachers", "/assignment", "/schedule", "/thesis", "/kiem-tra-van-bang", "/courses", "/academic"];
const adminRoutes = ["/admin", "/admin/tai-khoan", "/admin/nhat-ky"];
const legacyOffice:Record<string,string>={"/admin/danh-muc":"/phong-dao-tao/danh-muc","/admin/thong-bao":"/phong-dao-tao/thong-bao","/admin/thong-ke-diem":"/phong-dao-tao/thong-ke-diem","/admin/diem":"/phong-dao-tao/thong-ke-diem"};
function destination(path:string,role?:SessionUser['role']):string|null {
  if(publicRoutes.has(path))return null;
  if(!role)return "/";
  if(role==="admin")return adminRoutes.includes(path)?null:"/admin";
  if(role==="training_office")return legacyOffice[path] || (officeRoutes.includes(path)||path==="/phong-dao-tao"||path.startsWith("/phong-dao-tao/")?null:"/phong-dao-tao");
  if(role==="student")return studentRoutes.includes(path)?null:"/home";
  return path==="/giang-vien"?"/giang-vien/thong-tin":"/giang-vien/tra-cuu-diem";
}

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let check = 0;
    const verify = async () => {
      const currentCheck = ++check;
      let session: SessionUser | null = null;
      try { session = await verifySession(); }
      catch { session = null; }
      if (cancelled || currentCheck !== check) return;
      setUser(session);
      setLoading(false);

      if (pathname === "/login" && session) {
        router.replace(session.role === "admin" ? "/admin" : session.role === "training_office" ? "/phong-dao-tao" : "/");
        return;
      }
      const target=destination(pathname,session?.role);if(target)router.replace(target);
    };
    // Navigation verifies the session in the background so the existing shell
    // (including sidebar scroll/collapse state) stays mounted.
    void verify();
    const onAuthChanged = () => {
      setLoading(true);
      setUser(null);
      void verify();
    };
    window.addEventListener("agu-auth-changed", onAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("agu-auth-changed", onAuthChanged);
    };
  }, [pathname, router]);

  if (publicRoutes.has(pathname)) return <>{children}</>;
  const blocked = !!destination(pathname,user?.role);
  if (loading || blocked) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f8fafc", color: "#64748b" }}>Đang kiểm tra quyền truy cập hệ thống...</div>;

  // Học viên dùng cổng thông tin riêng. Phòng đào tạo dùng bố cục quản lý.
  if (user?.role === "student" && studentRoutes.includes(pathname)) return <>{children}</>;
  return (
    <div className="app-layout management-layout">
      <Sidebar role={user.role || "student"} />
      <div className="main-wrapper">
        <Header />
        <main className="main-content">{children}</main>
        <Footer />
      </div>
    </div>
  );
}
