// Verb forms for each person (spec: 多語言, 人稱變化).

/** Present tense, in the order the forms are stored. */
export const persons = ['yo', 'tú', 'él', 'nosotros', 'vosotros', 'ellos'] as const;

export const hasConjugation = (lang: string) => lang === 'es';

/** Undefined when nothing is filled in. */
export function cleanForms(forms?: string[]): string[] | undefined {
  const cleaned = forms?.map((form) => form.normalize('NFC').trim());
  return cleaned?.some(Boolean) ? cleaned : undefined;
}
