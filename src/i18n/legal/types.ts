import type { Locale } from '@/i18n/locales';

/*
 * Legal documents of the public site, one file per document under src/i18n/legal, each holding the
 * text in every language. A body entry is a paragraph, or a bullet list.
 */
export type LegalBlock = string | { list: string[] };

export interface LegalSection {
  heading: string;
  body: LegalBlock[];
}

export interface LegalDoc {
  /** The page heading and the browser title. */
  title: string;
  /** One or two sentences under the heading, also the meta description. */
  summary: string;
  sections: LegalSection[];
}

export type LegalTranslations = Record<Locale, LegalDoc>;

export const legalKeys = ['terms', 'privacy', 'aml', 'cookies', 'risks', 'withdrawal'] as const;
export type LegalKey = (typeof legalKeys)[number];

/** The date every document was last reviewed (ISO, shown in each language's format). */
export const legalUpdatedAt = '2026-12-15';
