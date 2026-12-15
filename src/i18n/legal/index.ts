import { doc as aml } from '@/i18n/legal/aml';
import { doc as cookies } from '@/i18n/legal/cookies';
import { doc as privacy } from '@/i18n/legal/privacy';
import { doc as risks } from '@/i18n/legal/risks';
import { doc as terms } from '@/i18n/legal/terms';
import { legalKeys, type LegalKey, type LegalTranslations } from '@/i18n/legal/types';
import { doc as withdrawal } from '@/i18n/legal/withdrawal';
import { routes, type Locale } from '@/i18n/locales';

export const legalDocs: Record<LegalKey, LegalTranslations> = { terms, privacy, aml, cookies, risks, withdrawal };

/** The words of the legal page frame, around each document's own text. */
export const legalUi: Record<Locale, { updated: string; onThisPage: string; operator: string; contactTitle: string; contactText: string; others: string }> = {
  es: {
    updated: 'Última actualización',
    onThisPage: 'En esta página',
    operator: 'Responsable',
    contactTitle: 'Contacto',
    contactText: 'Para consultas, pedidos sobre tus datos o reclamos, escribinos a',
    others: 'Otros documentos legales',
  },
  en: {
    updated: 'Last updated',
    onThisPage: 'On this page',
    operator: 'Operator',
    contactTitle: 'Contact',
    contactText: 'For questions, requests about your data or complaints, write to',
    others: 'Other legal documents',
  },
  pt: {
    updated: 'Última atualização',
    onThisPage: 'Nesta página',
    operator: 'Responsável',
    contactTitle: 'Contato',
    contactText: 'Para dúvidas, pedidos sobre seus dados ou reclamações, escreva para',
    others: 'Outros documentos legais',
  },
};

/** getStaticPaths for one language: the last segment of each document's path in that language. */
export const legalPaths = (lang: Locale) =>
  legalKeys.map((key) => ({ params: { doc: routes[key][lang].split('/').pop()! }, props: { docKey: key } }));
