import type { FormField } from './document-forms.cjs';
export function customDocumentFields(input: unknown, name: string, createKey: () => string): FormField[];

export function appendDocumentFields(existing: FormField[], input: unknown, createKey: () => string): FormField[];
