export type FormField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "date" | "number" | "select" | "table" | "month";
  required: boolean;
  options?: string[];
  columns?: FormField[];
  hidden?: boolean;
  defaultValue?: string;
  profileKey?: string;
  readOnly?: boolean;
};
export type DocumentForm = {
  id: string;
  kind: string;
  name: string;
  version: number;
  fields: FormField[];
  publishedAt: string | null;
  publishedBy: string;
  customFields?: boolean;
  active?: boolean;
  templateId?: string;
  instructions?: string;
  group?: string;
  sourceFiles?: { file: string; sha256: string; part?: string }[];
};
export function defaultDocumentForms(): DocumentForm[];
export function documentForms(store: Record<string, any>): DocumentForm[];
export function latestForms(store: Record<string, any>): DocumentForm[];
export function publishedForm(
  store: Record<string, any>,
  id: string,
  version: number,
): DocumentForm | undefined;
export function addFormField(
  store: Record<string, any>,
  input: any,
  actor: string,
  key: string,
): DocumentForm;
export function validateFormValues(
  form: DocumentForm,
  input: unknown,
): Record<string, string>;

export function displayFormValue(
  field: FormField,
  value: string | undefined,
): string;
