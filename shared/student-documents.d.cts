export type DocumentFilters = {
  form?: string;
  stage?: string;
  classCode?: string;
  cohort?: string;
  from?: string;
  to?: string;
  search?: string;
  kind?: string;
  status?: string;
  student?: string;
};
export const kinds: Record<string, string>;
export const statuses: Record<string, string>;
export function documentDate(value: unknown): string;
export function validateDocumentDates(filters?: DocumentFilters): string | null;
export function filterDocuments<T extends Record<string, any>>(
  rows: T[],
  filters?: DocumentFilters,
): T[];

export function documentFormKey(row: {formId?: string;kind:string;formSnapshot?:{id?:string}}): string;
export type DocumentFormGroup = {key:string;name:string;active:boolean;total:number;pending:number;supplement:number;processed:number;studentCount:number};
export function documentFormGroups(rows: Record<string, any>[], forms?: {id:string;name:string;active?:boolean}[]): DocumentFormGroup[];
