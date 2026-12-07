export type StudentStatusKey = "studying" | "graduated" | "overdue";
export const STUDENT_STATUSES: readonly { readonly key: StudentStatusKey; readonly label: string }[];
export function studentStatus(row: Record<string, any>): StudentStatusKey | "other";
export function validateStudentStatus(value: unknown): string | null;
