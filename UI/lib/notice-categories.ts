export const noticeCategories = {
  tuyen_sinh: "Tin tuyển sinh",
  dao_tao: "Tin đào tạo",
  khac: "Tin khác",
} as const;
export type NoticeCategory = keyof typeof noticeCategories;
export function noticeCategory(value: unknown): NoticeCategory {
  return typeof value === "string" && Object.hasOwn(noticeCategories, value)
    ? (value as NoticeCategory)
    : "khac";
}
