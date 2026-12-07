export function readAccounts(role: string): any[];
export function writeAccounts(role: string, rows: any[]): void;
export function mutateAccounts<T>(
  role: string,
  operation: (rows: any[]) => T,
): T;
export function hashPassword(password: string): string;

export function teacherInitialPassword(name: string): string;
export function provisionProfileAccount(
  role: "student" | "teacher",
  profile: Record<string, any>,
  store: Record<string, any[]>,
  actor: string,
  saveProfile: () => void,
): { username: string };

export function studentAccountBlocked(profile: Record<string, any>): boolean;
export function syncStudentAccountStatus<T>(store: Record<string, any>, saveProfile?: () => T): T;
