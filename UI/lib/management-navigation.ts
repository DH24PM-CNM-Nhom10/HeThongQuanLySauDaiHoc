import type { SessionUser } from "./session-client";
export const officeWorkspaces = [
  {
    label: "Tổng quan và báo cáo",
    href: "/phong-dao-tao",
    tabs: [{ href: "/phong-dao-tao", label: "Tổng quan đào tạo thạc sĩ" }],
  },
  {
    label: "Hồ sơ và nhập học",
    href: "/students",
    tabs: [
      { href: "/students", label: "Hồ sơ học viên" },
      { href: "/kiem-tra-van-bang", label: "Hồ sơ điện tử và minh chứng" },
      { href: "/phong-dao-tao/bieu-mau", label: "Biểu mẫu hồ sơ" },
    ],
  },
  {
    label: "Giảng dạy và lịch học",
    href: "/assignment",
    tabs: [
      { href: "/assignment", label: "Phân công và lớp học" },
      { href: "/teachers", label: "Giảng viên" },
      { href: "/schedule", label: "Thời khóa biểu Excel" },
      { href: "/phong-dao-tao/danh-muc", label: "Ngành, khóa và lớp" },
    ],
  },
  {
    label: "Xét và công nhận tốt nghiệp",
    href: "/phong-dao-tao/tot-nghiep",
    tabs: [
      {
        href: "/phong-dao-tao/tot-nghiep",
        label: "Hồ sơ và quyết định tốt nghiệp",
      },
      { href: "/phong-dao-tao/ngoai-ngu", label: "Chuẩn đầu ra ngoại ngữ" },
      { href: "/thesis", label: "Luận văn / Đề án" },
    ],
  },
  {
    label: "Thông báo và nhắc hạn",
    href: "/phong-dao-tao/thong-bao",
    tabs: [{ href: "/phong-dao-tao/thong-bao", label: "Thông báo" }],
  },
  {
    label: "Quản lý tài khoản",
    href: "/phong-dao-tao/tai-khoan/hoc-vien",
    tabs: [
      {
        href: "/phong-dao-tao/tai-khoan/hoc-vien",
        label: "Tài khoản học viên",
      },
      {
        href: "/phong-dao-tao/tai-khoan/giang-vien",
        label: "Tài khoản giảng viên",
      },
    ],
  },
];
export function officeWorkspace(pathname: string) {
  return officeWorkspaces.find((group) =>
    group.tabs.some((tab) => tab.href === pathname),
  );
}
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
          { href: "/admin/tai-khoan", label: "Tài khoản hệ thống" },
          { href: "/admin/nhat-ky", label: "Nhật ký hoạt động" },
        ],
      },
      { label: "Điều hướng", items: [{ href: "/", label: "Cổng thông tin" }] },
    ],
  },
  exam_office: {
    title: "Khảo thí và ĐBCL",
    home: "/khao-thi",
    groups: [
      {
        label: "Quản lý điểm",
        items: [{ href: "/khao-thi", label: "Bảng điểm" }],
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
        items: [{ href: "/phong-dao-tao", label: "Tổng quan đào tạo" }],
      },
      {
        label: "Hồ sơ học viên",
        items: [
          { href: "/students", label: "Danh sách học viên" },
          { href: "/kiem-tra-van-bang", label: "Hồ sơ và minh chứng" },
          { href: "/phong-dao-tao/bieu-mau", label: "Biểu mẫu hồ sơ" },
        ],
      },
      {
        label: "Giảng dạy",
        items: [
          { href: "/teachers", label: "Danh sách giảng viên" },
          { href: "/assignment", label: "Phân công giảng dạy" },
          { href: "/schedule", label: "Thời khóa biểu" },
        ],
      },
      {
        label: "Kết quả đào tạo",
        items: [
          { href: "/thesis", label: "Luận văn và đề án" },
          { href: "/phong-dao-tao/ngoai-ngu", label: "Chuẩn đầu ra ngoại ngữ" },
          { href: "/phong-dao-tao/tot-nghiep", label: "Xét tốt nghiệp" },
        ],
      },
      {
        label: "Quản lý chung",
        items: [
          { href: "/phong-dao-tao/danh-muc", label: "Danh mục đào tạo" },
          { href: "/phong-dao-tao/thong-bao", label: "Thông báo" },
          {
            href: "/phong-dao-tao/tai-khoan/hoc-vien",
            label: "Tài khoản học viên",
          },
          {
            href: "/phong-dao-tao/tai-khoan/giang-vien",
            label: "Tài khoản giảng viên",
          },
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
      : role === "exam_office"
        ? managementNavigation.exam_office.home
        : "/";
}
