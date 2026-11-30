export function classify(
  store: Record<string, any[]>,
  input: any,
  remove?: boolean,
): any;
export function saveAdmission(store: Record<string, any[]>, input: any): any;
export function admissionSummary(row: any): any;
export function workforce(
  teachers: Record<string, any>[],
  unit?: string,
): {
  total: number;
  units: string[];
  groups: { category: string; label: string; count: number; rate: number }[];
};
export function validateThesisMetadata(
  record: Record<string, any>,
  previous?: Record<string, any>,
): string | null;
