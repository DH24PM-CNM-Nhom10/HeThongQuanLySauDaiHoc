// UI/app/layout.tsx
import type { Metadata } from "next";
import "./design-system.css";
import "./globals.css";
import "./management.css";
import "./data-grid.css";
import "./workspace.css";
import AuthGuard from "../components/auth/AuthGuard";

export const metadata: Metadata = {
  title: "Hệ thống Quản lý Đào tạo Thạc sĩ | AGU",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body data-ui="compact">
        <AuthGuard>{children}</AuthGuard>
      </body>
    </html>
  );
}
