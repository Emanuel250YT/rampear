/**
 * Site-wide settings for the Rampear landing.
 *
 * `signupUrl` is the page's one main action (nav, hero and close): the app's sign-up page.
 * `signinUrl` is the app's sign-in page, linked next to it in the nav.
 * `contactUrl` still points at a placeholder `.example` inbox: replace it before publishing.
 */
export const site = {
  name: 'Rampear',
  lang: 'es',
  title: 'Rampear: rampa de pesos a cripto y de cripto a pesos',
  description:
    'Transferí pesos y recibí cripto en tu cuenta de destino, en la moneda y la red que elijas. Enviá cripto y cobrá en tu CBU, CVU o alias. Para personas y empresas.',
  signupLabel: 'Crear cuenta',
  signupUrl: '/registro',
  signinUrl: '/ingresar',
  contactUrl: 'mailto:hola@rampear.example',
  contactEmail: 'hola@rampear.example',
  /**
   * The company that operates Rampear, shown in the footer and on every legal page. Empty fields are
   * left out: fill them in before publishing the legal pages.
   */
  operator: {
    legalName: '',
    taxId: '',
    address: '',
  },
  /**
   * The light/dark switch (ThemeToggle.astro, chrome.ts). Off: the landing is dark only, green on
   * black. The stylesheet carries only the dark palette now; the old light one is in the git history
   * (the first landing) if the switch ever comes back.
   */
  themeSwitch: false,
  /**
   * Rampear's social accounts, listed under "social and contact" in the footer next to the inbox.
   * Only entries with a URL are shown: fill them in once the accounts exist.
   */
  socials: [
    { label: 'Instagram', href: '' },
    { label: 'X', href: '' },
    { label: 'LinkedIn', href: '' },
    { label: 'Telegram', href: '' },
  ] as readonly { label: string; href: string }[],
  /** Argentina's national consumer complaints form (required link for online services). */
  consumerComplaintsUrl: 'https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario',
} as const;

/** One-word nav entries, each pointing at a section id on the page. */
export const navLinks = [
  { label: 'Producto', href: '#app' },
  { label: 'Cuentas', href: '#cuentas' },
  { label: 'Pasos', href: '#pasos' },
  { label: 'Preguntas', href: '#preguntas' },
] as const;
