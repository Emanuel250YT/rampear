/*
 * The public site's languages. Spanish is the default and lives at the root; English and
 * Portuguese live under /en and /pt. The app (sign-up, sign-in, /app, /admin) is Spanish only.
 */
export const locales = ['es', 'en', 'pt'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'es';

export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (locales as readonly string[]).includes(value);

/** The name of each language in itself, for the language menu. */
export const localeNames: Record<Locale, string> = { es: 'Español', en: 'English', pt: 'Português' };
/** The flag shown beside each language in the language menu (public/flags, sources in its SOURCES.md). */
export const localeFlags: Record<Locale, string> = { es: '/flags/ar.svg', en: '/flags/us.svg', pt: '/flags/br.svg' };

/** The `lang` attribute and the BCP 47 tag used for number and date formatting. */
export const htmlLang: Record<Locale, string> = { es: 'es-AR', en: 'en', pt: 'pt-BR' };
export const numberLocale: Record<Locale, string> = { es: 'es-AR', en: 'en-US', pt: 'pt-BR' };
export const ogLocale: Record<Locale, string> = { es: 'es_AR', en: 'en_US', pt: 'pt_BR' };

/** Every translated page and its path in each language. */
export const routes = {
  home: { es: '/', en: '/en/', pt: '/pt/' },
  developers: { es: '/desarrolladores', en: '/en/developers', pt: '/pt/desenvolvedores' },
  terms: { es: '/legal/terminos', en: '/en/legal/terms', pt: '/pt/legal/termos' },
  privacy: { es: '/legal/privacidad', en: '/en/legal/privacy', pt: '/pt/legal/privacidade' },
  aml: { es: '/legal/prevencion-de-lavado', en: '/en/legal/aml-kyc', pt: '/pt/legal/prevencao-a-lavagem' },
  cookies: { es: '/legal/cookies', en: '/en/legal/cookies', pt: '/pt/legal/cookies' },
  risks: { es: '/legal/riesgos', en: '/en/legal/risks', pt: '/pt/legal/riscos' },
  withdrawal: { es: '/legal/arrepentimiento', en: '/en/legal/cancellation', pt: '/pt/legal/arrependimento' },
} as const satisfies Record<string, Record<Locale, string>>;
export type PageKey = keyof typeof routes;

/** A section of the home page in a given language (the nav and footer link to these). */
export const homeSection = (lang: Locale, id: string): string => `${routes.home[lang]}#${id}`;
