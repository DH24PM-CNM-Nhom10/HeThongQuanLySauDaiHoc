import type { SessionUser } from "./session-client";
export const managementNavigation = {
  admin: {
    title: "Quản trị hệ thống",
    home: "/admin",
    groups: [
      {
        label: "Tổng quan",
        items: [{ href: "/admin", label: "Tổng quan hệ thống" }],
      },
      {
        label: "Quản trị",
        items: [
          { href: "/admin/tai-khoan", label: "Tài khoản Phòng đào tạo" },
          { href: "/admin/nhat-ky", label: "Nhật ký hệ thống" },
        ],
      },
      { label: "Điều hướng", items: [{ href: "/", label: "Cổng thông tin" }] },
    ],
  },
  training_office: {
    title: "Phòng đào tạo",
    home: "/phong-dao-tao",
    groups: [
      {
        label: "Tổng quan",
        items: [
          { href: "/phong-dao-tao", label: "Báo cáo tổng hợp" },
          { href: "/phong-dao-tao/tuyen-sinh", label: "Quy mô tuyển sinh" },
          {
            href: "/phong-dao-tao/thong-ke-doi-ngu",
            label: "Thống kê đội ngũ",
          },
        ],
      },
      {
        label: "Hồ sơ đào tạo",
        items: [
          { href: "/students", label: "Học viên" },
          { href: "/teachers", label: "Giảng viên" },
          { href: "/kiem-tra-van-bang", label: "Hồ sơ và minh chứng" },
        ],
      },
      {
        label: "Tổ chức giảng dạy",
        items: [
          { href: "/assignment", label: "Phân công giảng dạy" },
          { href: "/schedule", label: "Thời khóa biểu" },
        ],
      },
      {
        label: "Kết quả đào tạo",
        items: [
          { href: "/phong-dao-tao/thong-ke-diem", label: "Thống kê điểm số" },
          { href: "/thesis", label: "Luận văn / Đề án" },
          { href: "/phong-dao-tao/tot-nghiep", label: "Tốt nghiệp" },
          { href: "/phong-dao-tao/ngoai-ngu", label: "Chuẩn đầu ra ngoại ngữ" },
        ],
      },
      {
        label: "Danh mục và thông báo",
        items: [
          { href: "/phong-dao-tao/danh-muc", label: "Danh mục đào tạo" },
          { href: "/phong-dao-tao/tt74", label: "Phân loại TT74" },
          { href: "/courses", label: "Môn học tham chiếu" },
          { href: "/phong-dao-tao/thong-bao", label: "Thông báo đào tạo" },
        ],
      },
      {
        label: "Tài khoản",
        items: [
          { href: "/phong-dao-tao/tai-khoan", label: "Quản lý tài khoản" },
        ],
      },
      { label: "Điều hướng", items: [{ href: "/", label: "Cổng thông tin" }] },
    ],
  },
};
export function loginDestination(role: SessionUser["role"]) {
  return role === "admin"
    ? managementNavigation.admin.home
    : role === "training_office"
      ? managementNavigation.training_office.home
      : "/";
}
