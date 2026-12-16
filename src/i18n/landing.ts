import { networkCount } from '@/config/networks';
import type { Locale } from '@/i18n/locales';

/*
 * Every word of the landing (home page, nav and footer) in each language. Copy rules: Rampear is a
 * ramp, never a wallet (no balance); marketing copy says "crypto" or "US$", never a token name; no
 * provider is named (the one exception: Cosmos, by the owner's choice, among the companies that trust
 * Rampear). Networks: Stellar first, and the whole list, never "and more". A heading with a
 * highlighted word is [before, highlighted, after].
 */
type Highlighted = readonly [string, string, string];
/** A direction of the ramp: the card's words and the two ends of its diagram. */
interface RampCard {
  tag: string;
  title: string;
  text: string;
  from: string;
  to: string;
  cta: string;
}

export interface LandingCopy {
  meta: { title: string; description: string };
  nav: {
    skip: string;
    main: string;
    quote: string;
    how: string;
    business: string;
    api: string;
    faq: string;
    signin: string;
    signup: string;
    language: string;
    toDark: string;
    toLight: string;
  };
  hero: {
    /** The live-price chip over the headline. */
    live: string;
    chip: string;
    lines: readonly [string, string];
    lead: string;
    ctaQuote: string;
    /** The stats row: the two live prices. */
    stats: { buy: string; sell: string };
  };
  /** The carousel of every network under the hero. */
  networks: { label: string };
  /** The carousel of the companies that trust Rampear, under the networks. */
  trust: { label: string };
  /** The ramp: both directions and the API, as three cards. */
  ramp: {
    eyebrow: string;
    heading: Highlighted;
    lead: string;
    in: RampCard;
    out: RampCard;
    api: { tag: string; title: string; text: string; cta: string };
  };
  quote: {
    eyebrow: string;
    heading: Highlighted;
    lead: string;
    facts: readonly string[];
    tabsLabel: string;
    tabBuy: string;
    tabSell: string;
    unitLabel: string;
    unitFiat: string;
    unitUsd: string;
    cta: string;
  };
  /** Strings the calculator and the live prices write from the browser (landing.ts). */
  calc: {
    buy: { fiat: readonly [string, string]; usdt: readonly [string, string] };
    sell: { usdt: readonly [string, string]; fiat: readonly [string, string] };
    defaultFiat: string;
    defaultUsd: string;
    quoting: string;
    writeAmount: string;
    perDollar: string;
    noPrice: string;
    badAmount: string;
    unavailable: string;
  };
  steps: {
    eyebrow: string;
    heading: Highlighted;
    lead: string;
    lanes: readonly { name: string; flow: string; steps: readonly { title: string; text: string }[] }[];
  };
  why: {
    eyebrow: string;
    heading: Highlighted;
    lead: string;
    items: readonly { title: string; text: string }[];
  };
  business: {
    eyebrow: string;
    heading: Highlighted;
    lead: string;
    features: readonly { title: string; text: string }[];
    ctaAccount: string;
    ctaApi: string;
    codeTitle: string;
  };
  faq: {
    eyebrow: string;
    heading: Highlighted;
    leadBefore: string;
    leadLink: string;
    items: readonly { q: string; a: string }[];
  };
  close: { title: string; text: string; points: readonly { title: string; text: string }[] };
  footer: {
    blurb: string;
    ramp: string;
    onRamp: string;
    offRamp: string;
    calculator: string;
    business: string;
    businessAccount: string;
    api: string;
    help: string;
    faq: string;
    contact: string;
    signin: string;
    legal: string;
    terms: string;
    privacy: string;
    aml: string;
    cookies: string;
    risks: string;
    withdrawal: string;
    consumer: string;
    ownAccounts: string;
    disclaimer: string;
    theme: string;
    live: string;
    socials: string;
    /** The fixed back-to-top button's label (it shows only the logo's mark). */
    topLabel: string;
  };
}

const es: LandingCopy = {
  meta: {
    title: 'Rampear: rampa de pesos a cripto y de cripto a pesos',
    description:
      'Transferí pesos y recibí cripto en tu cuenta de destino, en la moneda y la red que elijas. Enviá cripto y cobrá en tu CBU, CVU o alias. Para personas y empresas.',
  },
  nav: {
    skip: 'Ir al contenido',
    main: 'Principal',
    quote: 'Cotizar',
    how: 'Cómo funciona',
    business: 'Empresas',
    api: 'API',
    faq: 'Preguntas',
    signin: 'Ingresar',
    signup: 'Crear cuenta',
    language: 'Idioma',
    toDark: 'Cambiar a modo oscuro',
    toLight: 'Cambiar a modo claro',
  },
  hero: {
    live: 'En vivo',
    chip: 'Dólar cripto',
    lines: ['Pesos a cripto,', 'cripto a pesos.'],
    lead: 'La rampa de entrada y salida para personas y empresas en Argentina. Transferís pesos y recibís cripto en tu cuenta de destino, o enviás cripto y cobrás en tu banco.',
    ctaQuote: 'Cotizar ahora',
    stats: { buy: 'Dólar cripto · entrada', sell: 'Dólar cripto · salida' },
  },
  networks: { label: 'Recibí y enviá en la red que ya usás' },
  trust: { label: 'Empresas que confían en nosotros' },
  ramp: {
    eyebrow: 'La rampa',
    heading: ['Una rampa, ', 'dos sentidos', ''],
    lead: 'Entrás con pesos y salís con cripto, o al revés. Cada operación va de una cuenta tuya a otra cuenta tuya, al precio que viste al cotizar.',
    in: { tag: 'Entrada', title: 'Pesos a cripto', text: 'Transferís desde tu banco y la cripto llega a tu cuenta de destino, en la moneda y la red que elegiste.', from: 'Tu banco', to: 'Tu cuenta de destino', cta: 'Empezar' },
    out: { tag: 'Salida', title: 'Cripto a pesos', text: 'Enviás desde tu billetera o tu exchange y cobrás en un CBU, CVU o alias a tu nombre.', from: 'Tu billetera', to: 'Tu CBU o alias', cta: 'Empezar' },
    api: { tag: 'Empresas', title: 'Tu sistema, por API', text: 'Cotizá y creá órdenes desde tu sistema, con claves que manejás vos y billeteras que autorizaste.', cta: 'Ver la API' },
  },
  quote: {
    eyebrow: 'Cotizador',
    heading: ['Sabé cuánto ', 'recibís', ' antes de empezar'],
    lead: 'Entrada o salida, el precio es en vivo y ya incluye todo. Elegí si querés fijar los pesos o los dólares.',
    facts: [
      'Sin comisiones aparte: lo que ves es lo que pagás.',
      'Sin saldo en Rampear: la cripto va directo a tu cuenta de destino.',
      'Los pesos salen solo a cuentas a tu nombre: nadie puede cobrar por vos.',
    ],
    tabsLabel: 'Operación',
    tabBuy: 'Entrada · pesos a cripto',
    tabSell: 'Salida · cripto a pesos',
    unitLabel: 'Escribir el monto en',
    unitFiat: 'Pesos',
    unitUsd: 'Dólares',
    cta: 'Crear cuenta para operar',
  },
  calc: {
    buy: { fiat: ['Pagás', 'Recibís en cripto'], usdt: ['Querés recibir', 'Pagás'] },
    sell: { usdt: ['Enviás en cripto', 'Cobrás en tu cuenta'], fiat: ['Querés cobrar', 'Enviás en cripto'] },
    defaultFiat: '100.000',
    defaultUsd: '100',
    quoting: 'Cotizando…',
    writeAmount: 'Escribí un monto',
    perDollar: 'por dólar cripto · precio de ahora',
    noPrice: 'sin cotización ahora',
    badAmount: 'Revisá el monto: puede estar por debajo del mínimo o por encima del máximo.',
    unavailable: 'No pudimos cotizar ahora. Probá en unos minutos.',
  },
  steps: {
    eyebrow: 'Cómo funciona',
    heading: ['Tres pasos, ', 'sin vueltas', ''],
    lead: 'Creás la orden, movés la plata y listo. El precio queda fijo desde que la creás.',
    lanes: [
      {
        name: 'Entrada',
        flow: 'Pesos a cripto',
        steps: [
          { title: 'Creás la orden', text: 'Elegís el monto y pegás la dirección de tu cuenta de destino. El precio queda fijo.' },
          { title: 'Transferís los pesos', text: 'El monto exacto, desde una cuenta bancaria a tu nombre.' },
          { title: 'Recibís tu cripto', text: 'En la moneda y la red que elegiste, directo en tu cuenta de destino.' },
        ],
      },
      {
        name: 'Salida',
        flow: 'Cripto a pesos',
        steps: [
          { title: 'Creás la orden', text: 'Elegís el monto y el CBU, CVU o alias a tu nombre donde cobrás.' },
          { title: 'Enviás tu cripto', text: 'A la dirección que te damos, desde tu billetera o tu exchange.' },
          { title: 'Cobrás en pesos', text: 'Te transferimos a tu cuenta apenas confirmamos tu envío.' },
        ],
      },
    ],
  },
  why: {
    eyebrow: 'Por qué Rampear',
    heading: ['Tu plata ', 'no se queda', ' en el medio'],
    lead: 'Movemos tus pesos y tu cripto entre tus propias cuentas. No hay saldo que cuidar ni claves que entregar.',
    items: [
      { title: 'Sin saldo en Rampear', text: 'La cripto va directo a tu cuenta de destino y los pesos a tu banco. No guardamos tu plata ni te pedimos claves privadas.' },
      { title: 'Precio todo incluido', text: 'Lo que ves al cotizar es lo que pagás: sin comisiones aparte ni costos de mantenimiento.' },
      { title: 'Solo cuentas a tu nombre', text: 'Entrás desde una cuenta con tu CUIT y cobrás en un CBU, CVU o alias tuyo. Nadie puede cobrar por vos.' },
      { title: 'Verificás una vez', text: 'Revisamos tu identidad antes de la primera operación y después operás sin repetir trámites.' },
      { title: 'Muchas monedas y redes', text: `Dólares digitales y otras criptomonedas en ${networkCount} redes, de Stellar y Solana a Ethereum, Base, Tron y Bitcoin.` },
      { title: 'Hecho para empresas', text: 'Límites más altos, claves de API, billeteras autorizadas y tu propia referencia en cada orden.' },
    ],
  },
  business: {
    eyebrow: 'Empresas',
    heading: ['Tu empresa opera ', 'por API', ''],
    lead: 'Cotizá, creá órdenes y seguilas desde tu sistema. Cada orden de entrada trae los datos para transferir a la cuenta de Rampear, y la cripto sale solo a billeteras que vos autorizaste.',
    features: [
      { title: 'API con claves', text: 'Las creás y revocás desde tu cuenta.' },
      { title: 'Billeteras autorizadas', text: 'Por API solo se envía a direcciones que aprobaste.' },
      { title: 'Límites para empresas', text: 'Más altos que los de una cuenta personal.' },
      { title: 'Tu referencia', text: 'Mandá tu número de orden y nunca se duplica.' },
    ],
    ctaAccount: 'Abrir cuenta de empresa',
    ctaApi: 'Ver la API',
    codeTitle: 'Crear una orden de entrada',
  },
  faq: {
    eyebrow: 'Preguntas',
    heading: ['Lo que nos preguntan ', 'antes', ' de empezar'],
    leadBefore: '¿Te queda alguna duda?',
    leadLink: 'Escribinos',
    items: [
      { q: '¿Rampear es una billetera?', a: 'No. Somos una rampa de entrada y salida: convertimos tus pesos en cripto y tu cripto en pesos. La cripto va directo a tu cuenta de destino, tu billetera o tu exchange, y los pesos a tu cuenta bancaria. No guardamos saldo ni te pedimos claves privadas.' },
      { q: '¿Qué necesito para abrir una cuenta?', a: 'Como persona, tu DNI y tu CUIT o CUIL. Como empresa, la razón social, el CUIT de la empresa y los datos de quien la representa. Revisamos todo antes de la primera operación.' },
      { q: '¿Cuánto cuesta?', a: 'El precio que ves ya incluye todo. No hay comisiones aparte ni costos de mantenimiento.' },
      { q: '¿Qué monedas y redes aceptan?', a: `Dólares digitales y otras criptomonedas en ${networkCount} redes, entre ellas Stellar, Solana, Ethereum, Base, Tron y Polygon. Elegís la moneda y la red al crear la orden, y el precio ya incluye la conversión.` },
      { q: '¿Desde qué cuentas puedo transferir?', a: 'Desde cualquier banco o billetera virtual de Argentina, con una cuenta a tu nombre o, si operás como empresa, de la empresa. Un pago con otro CUIT queda en revisión.' },
      { q: '¿A qué cuentas puedo retirar?', a: 'A un CBU, CVU o alias con tu CUIT, o con el de la empresa. Antes de vender te mostramos el titular.' },
      { q: '¿Tienen API para empresas?', a: 'Sí. Desde tu cuenta creás claves para cotizar y crear órdenes desde tu sistema, y elegís a qué billeteras se puede enviar.' },
    ],
  },
  close: {
    title: 'Abrí tu cuenta hoy',
    text: 'Personas y empresas. Verificás tu identidad una vez y ya podés entrar y salir de cripto con pesos.',
    points: [
      { title: 'Verificás una vez', text: 'DNI y CUIT o CUIL, y listo.' },
      { title: 'Precio en vivo', text: 'Todo incluido, sin sorpresas.' },
      { title: 'Siempre a tu nombre', text: 'Entrás y cobrás con tus cuentas.' },
    ],
  },
  footer: {
    blurb: 'La rampa de entrada y salida entre pesos argentinos y cripto, para personas y empresas.',
    ramp: 'Rampa',
    onRamp: 'Entrada: pesos a cripto',
    offRamp: 'Salida: cripto a pesos',
    calculator: 'Cotizador',
    business: 'Empresas',
    businessAccount: 'Cuenta de empresa',
    api: 'API',
    help: 'Ayuda',
    faq: 'Preguntas',
    contact: 'Contacto',
    signin: 'Ingresar',
    legal: 'Legal',
    terms: 'Términos y condiciones',
    privacy: 'Política de privacidad',
    aml: 'Prevención de lavado y KYC',
    cookies: 'Cookies',
    risks: 'Aviso de riesgos',
    withdrawal: 'Botón de arrepentimiento',
    consumer: 'Defensa de las y los consumidores. Para reclamos ingresá aquí',
    ownAccounts: 'Operá solo con cuentas a tu nombre.',
    disclaimer:
      'Rampear es una rampa de entrada y salida: no es un banco ni una billetera y no guarda saldo. Los criptoactivos no son moneda de curso legal, no los emite ni garantiza el Banco Central y su precio puede variar mucho.',
    theme: 'Tema',
    live: 'Precios en vivo',
    socials: 'Redes y contacto',
    topLabel: 'Volver arriba',
  },
};

const en: LandingCopy = {
  meta: {
    title: 'Rampear: Argentine pesos to crypto and crypto to pesos',
    description:
      'Transfer pesos and receive crypto in your destination account, in the coin and network you choose. Send crypto and get paid to your CBU, CVU or alias. For people and businesses.',
  },
  nav: {
    skip: 'Skip to content',
    main: 'Main',
    quote: 'Quote',
    how: 'How it works',
    business: 'Businesses',
    api: 'API',
    faq: 'FAQ',
    signin: 'Sign in',
    signup: 'Create account',
    language: 'Language',
    toDark: 'Switch to dark mode',
    toLight: 'Switch to light mode',
  },
  hero: {
    live: 'Live',
    chip: 'Crypto dollar',
    lines: ['Pesos to crypto,', 'crypto to pesos.'],
    lead: 'The on-ramp and off-ramp for people and businesses in Argentina. Transfer pesos and receive crypto in your destination account, or send crypto and get paid in your bank.',
    ctaQuote: 'Get a quote',
    stats: { buy: 'Crypto dollar · on-ramp', sell: 'Crypto dollar · off-ramp' },
  },
  networks: { label: 'Receive and send on the network you already use' },
  trust: { label: 'Companies that trust us' },
  ramp: {
    eyebrow: 'The ramp',
    heading: ['One ramp, ', 'two ways', ''],
    lead: 'Go in with pesos and out with crypto, or the other way round. Every order moves from one of your accounts to another, at the price you saw when you quoted.',
    in: { tag: 'On-ramp', title: 'Pesos to crypto', text: 'Transfer from your bank and the crypto lands in your destination account, in the currency and network you chose.', from: 'Your bank', to: 'Your destination account', cta: 'Get started' },
    out: { tag: 'Off-ramp', title: 'Crypto to pesos', text: 'Send from your wallet or exchange and get paid to a CBU, CVU or alias in your name.', from: 'Your wallet', to: 'Your CBU or alias', cta: 'Get started' },
    api: { tag: 'Businesses', title: 'Your system, by API', text: 'Quote and create orders from your own system, with keys you manage and wallets you approved.', cta: 'See the API' },
  },
  quote: {
    eyebrow: 'Quote',
    heading: ['Know what you ', 'get', ' before you start'],
    lead: 'On-ramp or off-ramp, the price is live and already includes everything. Choose whether to fix the pesos or the dollars.',
    facts: [
      'No separate fees: what you see is what you pay.',
      'No balance at Rampear: the crypto goes straight to your destination account.',
      'Pesos only go to accounts in your name: nobody can cash out for you.',
    ],
    tabsLabel: 'Order type',
    tabBuy: 'On-ramp · pesos to crypto',
    tabSell: 'Off-ramp · crypto to pesos',
    unitLabel: 'Enter the amount in',
    unitFiat: 'Pesos',
    unitUsd: 'Dollars',
    cta: 'Create an account to trade',
  },
  calc: {
    buy: { fiat: ['You pay', 'You get in crypto'], usdt: ['You want to get', 'You pay'] },
    sell: { usdt: ['You send in crypto', 'You get in your account'], fiat: ['You want to get', 'You send in crypto'] },
    defaultFiat: '100,000',
    defaultUsd: '100',
    quoting: 'Getting a quote…',
    writeAmount: 'Enter an amount',
    perDollar: 'per crypto dollar · current price',
    noPrice: 'no price right now',
    badAmount: 'Check the amount: it may be under the minimum or over the maximum.',
    unavailable: 'We couldn’t get a quote right now. Try again in a few minutes.',
  },
  steps: {
    eyebrow: 'How it works',
    heading: ['Three steps, ', 'no detours', ''],
    lead: 'Create the order, move the money, done. The price is fixed from the moment you create it.',
    lanes: [
      {
        name: 'On-ramp',
        flow: 'Pesos to crypto',
        steps: [
          { title: 'You create the order', text: 'Choose the amount and paste the address of your destination account. The price is locked.' },
          { title: 'You transfer the pesos', text: 'The exact amount, from a bank account in your name.' },
          { title: 'You get your crypto', text: 'In the coin and network you chose, straight to your destination account.' },
        ],
      },
      {
        name: 'Off-ramp',
        flow: 'Crypto to pesos',
        steps: [
          { title: 'You create the order', text: 'Choose the amount and the CBU, CVU or alias in your name where you get paid.' },
          { title: 'You send your crypto', text: 'To the address we give you, from your wallet or your exchange.' },
          { title: 'You get pesos', text: 'We transfer to your account as soon as we confirm your deposit.' },
        ],
      },
    ],
  },
  why: {
    eyebrow: 'Why Rampear',
    heading: ['Your money ', 'never sits', ' in between'],
    lead: 'We move your pesos and your crypto between your own accounts. There is no balance to look after and no keys to hand over.',
    items: [
      { title: 'No balance at Rampear', text: 'Crypto goes straight to your destination account and pesos to your bank. We never hold your money or ask for private keys.' },
      { title: 'All-in price', text: 'What you see when you quote is what you pay: no extra fees or upkeep costs.' },
      { title: 'Only accounts in your name', text: 'You pay from an account under your CUIT and get paid to your own CBU, CVU or alias. Nobody can cash out for you.' },
      { title: 'Verify once', text: 'We review your identity before your first order, then you trade without repeating paperwork.' },
      { title: 'Many currencies and networks', text: `Digital dollars and other cryptocurrencies on ${networkCount} networks, from Stellar and Solana to Ethereum, Base, Tron and Bitcoin.` },
      { title: 'Built for businesses', text: 'Higher limits, API keys, approved wallets and your own reference on every order.' },
    ],
  },
  business: {
    eyebrow: 'Businesses',
    heading: ['Your business trades ', 'by API', ''],
    lead: 'Quote, create orders and track them from your own system. Every on-ramp order comes with the details to transfer to Rampear’s account, and crypto only goes to wallets you authorized.',
    features: [
      { title: 'API keys', text: 'Create and revoke them from your account.' },
      { title: 'Authorized wallets', text: 'The API only sends to addresses you approved.' },
      { title: 'Business limits', text: 'Higher than a personal account’s.' },
      { title: 'Your reference', text: 'Send your order number and it is never duplicated.' },
    ],
    ctaAccount: 'Open a business account',
    ctaApi: 'See the API',
    codeTitle: 'Create an on-ramp order',
  },
  faq: {
    eyebrow: 'FAQ',
    heading: ['What people ask us ', 'before', ' starting'],
    leadBefore: 'Any other question?',
    leadLink: 'Write to us',
    items: [
      { q: 'Is Rampear a wallet?', a: 'No. We are an on-ramp and off-ramp: we turn your pesos into crypto and your crypto into pesos. The crypto goes straight to your destination account, your wallet or your exchange, and the pesos to your bank account. We hold no balance and never ask for private keys.' },
      { q: 'What do I need to open an account?', a: 'As a person, your DNI (Argentine ID) and your CUIT or CUIL (tax ID). As a business, the legal name, the company’s CUIT and the details of its representative. We review everything before your first order.' },
      { q: 'How much does it cost?', a: 'The price you see already includes everything. There are no separate fees or maintenance costs.' },
      { q: 'Which coins and networks do you accept?', a: `Digital dollars and other cryptocurrencies on ${networkCount} networks, Stellar, Solana, Ethereum, Base, Tron and Polygon among them. You pick the coin and network when you create the order, and the price already includes the conversion.` },
      { q: 'Which accounts can I transfer from?', a: 'From any bank or digital wallet in Argentina, with an account in your name or, if you trade as a business, the company’s. A payment from another CUIT is held for review.' },
      { q: 'Which accounts can I withdraw to?', a: 'To a CBU, CVU or alias under your CUIT, or the company’s. Before you sell, we show you the account holder.' },
      { q: 'Do you have an API for businesses?', a: 'Yes. From your account you create keys to quote and create orders from your system, and you choose which wallets it can send to.' },
    ],
  },
  close: {
    title: 'Open your account today',
    text: 'People and businesses. Verify your identity once and you can move between pesos and crypto.',
    points: [
      { title: 'Verify once', text: 'ID and CUIT or CUIL, and you are set.' },
      { title: 'Live price', text: 'All-in, no surprises.' },
      { title: 'Always in your name', text: 'Pay and get paid with your own accounts.' },
    ],
  },
  footer: {
    blurb: 'The on-ramp and off-ramp between Argentine pesos and crypto, for people and businesses.',
    ramp: 'Ramp',
    onRamp: 'On-ramp: pesos to crypto',
    offRamp: 'Off-ramp: crypto to pesos',
    calculator: 'Quote',
    business: 'Businesses',
    businessAccount: 'Business account',
    api: 'API',
    help: 'Help',
    faq: 'FAQ',
    contact: 'Contact',
    signin: 'Sign in',
    legal: 'Legal',
    terms: 'Terms and conditions',
    privacy: 'Privacy policy',
    aml: 'AML and KYC policy',
    cookies: 'Cookies',
    risks: 'Risk disclosure',
    withdrawal: 'Cancellation (withdrawal)',
    consumer: 'Consumer protection (Argentina): file a complaint here',
    ownAccounts: 'Only trade with accounts in your name.',
    disclaimer:
      'Rampear is an on-ramp and off-ramp: it is not a bank or a wallet and holds no balance. Crypto assets are not legal tender, are not issued or guaranteed by the Central Bank of Argentina, and their price can change sharply.',
    theme: 'Theme',
    live: 'Live prices',
    socials: 'Social and contact',
    topLabel: 'Back to top',
  },
};

const pt: LandingCopy = {
  meta: {
    title: 'Rampear: pesos argentinos em cripto e cripto em pesos',
    description:
      'Transfira pesos e receba cripto na sua conta de destino, na moeda e na rede que você escolher. Envie cripto e receba no seu CBU, CVU ou alias. Para pessoas e empresas.',
  },
  nav: {
    skip: 'Pular para o conteúdo',
    main: 'Principal',
    quote: 'Cotar',
    how: 'Como funciona',
    business: 'Empresas',
    api: 'API',
    faq: 'Perguntas',
    signin: 'Entrar',
    signup: 'Criar conta',
    language: 'Idioma',
    toDark: 'Mudar para o modo escuro',
    toLight: 'Mudar para o modo claro',
  },
  hero: {
    live: 'Ao vivo',
    chip: 'Dólar cripto',
    lines: ['Pesos em cripto,', 'cripto em pesos.'],
    lead: 'A rampa de entrada e saída para pessoas e empresas na Argentina. Você transfere pesos e recebe cripto na sua conta de destino, ou envia cripto e recebe no seu banco.',
    ctaQuote: 'Cotar agora',
    stats: { buy: 'Dólar cripto · entrada', sell: 'Dólar cripto · saída' },
  },
  networks: { label: 'Receba e envie na rede que você já usa' },
  trust: { label: 'Empresas que confiam em nós' },
  ramp: {
    eyebrow: 'A rampa',
    heading: ['Uma rampa, ', 'dois sentidos', ''],
    lead: 'Você entra com pesos e sai com cripto, ou o contrário. Cada operação vai de uma conta sua para outra conta sua, pelo preço que você viu ao cotar.',
    in: { tag: 'Entrada', title: 'Pesos em cripto', text: 'Você transfere do seu banco e a cripto chega na sua conta de destino, na moeda e na rede que escolheu.', from: 'Seu banco', to: 'Sua conta de destino', cta: 'Começar' },
    out: { tag: 'Saída', title: 'Cripto em pesos', text: 'Você envia da sua carteira ou exchange e recebe em um CBU, CVU ou alias no seu nome.', from: 'Sua carteira', to: 'Seu CBU ou alias', cta: 'Começar' },
    api: { tag: 'Empresas', title: 'Seu sistema, por API', text: 'Cote e crie ordens a partir do seu sistema, com chaves que você controla e carteiras que você autorizou.', cta: 'Ver a API' },
  },
  quote: {
    eyebrow: 'Cotação',
    heading: ['Saiba quanto você ', 'recebe', ' antes de começar'],
    lead: 'Entrada ou saída, o preço é ao vivo e já inclui tudo. Escolha se quer fixar os pesos ou os dólares.',
    facts: [
      'Sem taxas à parte: o que você vê é o que você paga.',
      'Sem saldo na Rampear: a cripto vai direto para a sua conta de destino.',
      'Os pesos só saem para contas no seu nome: ninguém pode receber por você.',
    ],
    tabsLabel: 'Operação',
    tabBuy: 'Entrada · pesos em cripto',
    tabSell: 'Saída · cripto em pesos',
    unitLabel: 'Digitar o valor em',
    unitFiat: 'Pesos',
    unitUsd: 'Dólares',
    cta: 'Criar conta para operar',
  },
  calc: {
    buy: { fiat: ['Você paga', 'Você recebe em cripto'], usdt: ['Você quer receber', 'Você paga'] },
    sell: { usdt: ['Você envia em cripto', 'Você recebe na sua conta'], fiat: ['Você quer receber', 'Você envia em cripto'] },
    defaultFiat: '100.000',
    defaultUsd: '100',
    quoting: 'Cotando…',
    writeAmount: 'Digite um valor',
    perDollar: 'por dólar cripto · preço de agora',
    noPrice: 'sem cotação agora',
    badAmount: 'Confira o valor: ele pode estar abaixo do mínimo ou acima do máximo.',
    unavailable: 'Não conseguimos cotar agora. Tente de novo em alguns minutos.',
  },
  steps: {
    eyebrow: 'Como funciona',
    heading: ['Três passos, ', 'sem rodeios', ''],
    lead: 'Você cria a ordem, move o dinheiro e pronto. O preço fica fixo desde que você a cria.',
    lanes: [
      {
        name: 'Entrada',
        flow: 'Pesos em cripto',
        steps: [
          { title: 'Você cria a ordem', text: 'Escolhe o valor e cola o endereço da sua conta de destino. O preço fica fixo.' },
          { title: 'Você transfere os pesos', text: 'O valor exato, de uma conta bancária no seu nome.' },
          { title: 'Você recebe sua cripto', text: 'Na moeda e na rede que escolheu, direto na sua conta de destino.' },
        ],
      },
      {
        name: 'Saída',
        flow: 'Cripto em pesos',
        steps: [
          { title: 'Você cria a ordem', text: 'Escolhe o valor e o CBU, CVU ou alias no seu nome onde vai receber.' },
          { title: 'Você envia sua cripto', text: 'Para o endereço que informamos, da sua carteira ou da sua exchange.' },
          { title: 'Você recebe em pesos', text: 'Transferimos para a sua conta assim que confirmamos o seu envio.' },
        ],
      },
    ],
  },
  why: {
    eyebrow: 'Por que a Rampear',
    heading: ['Seu dinheiro ', 'não fica parado', ' no meio'],
    lead: 'Movemos seus pesos e sua cripto entre as suas próprias contas. Não há saldo para cuidar nem chaves para entregar.',
    items: [
      { title: 'Sem saldo na Rampear', text: 'A cripto vai direto para a sua conta de destino e os pesos para o seu banco. Não guardamos o seu dinheiro nem pedimos chaves privadas.' },
      { title: 'Preço com tudo incluído', text: 'O que você vê ao cotar é o que você paga: sem taxas extras nem custos de manutenção.' },
      { title: 'Só contas no seu nome', text: 'Você paga de uma conta com o seu CUIT e recebe em um CBU, CVU ou alias seu. Ninguém pode receber por você.' },
      { title: 'Verificação única', text: 'Revisamos a sua identidade antes da primeira operação e depois você opera sem repetir trâmites.' },
      { title: 'Muitas moedas e redes', text: `Dólares digitais e outras criptomoedas em ${networkCount} redes, de Stellar e Solana a Ethereum, Base, Tron e Bitcoin.` },
      { title: 'Feito para empresas', text: 'Limites maiores, chaves de API, carteiras autorizadas e a sua própria referência em cada ordem.' },
    ],
  },
  business: {
    eyebrow: 'Empresas',
    heading: ['Sua empresa opera ', 'por API', ''],
    lead: 'Cote, crie ordens e acompanhe tudo pelo seu sistema. Cada ordem de entrada traz os dados para transferir para a conta da Rampear, e a cripto só sai para carteiras que você autorizou.',
    features: [
      { title: 'API com chaves', text: 'Você cria e revoga pela sua conta.' },
      { title: 'Carteiras autorizadas', text: 'Pela API só se envia para endereços que você aprovou.' },
      { title: 'Limites para empresas', text: 'Mais altos que os de uma conta pessoal.' },
      { title: 'Sua referência', text: 'Envie o seu número de pedido e ele nunca se duplica.' },
    ],
    ctaAccount: 'Abrir conta de empresa',
    ctaApi: 'Ver a API',
    codeTitle: 'Criar uma ordem de entrada',
  },
  faq: {
    eyebrow: 'Perguntas',
    heading: ['O que nos perguntam ', 'antes', ' de começar'],
    leadBefore: 'Ficou alguma dúvida?',
    leadLink: 'Escreva para nós',
    items: [
      { q: 'A Rampear é uma carteira?', a: 'Não. Somos uma rampa de entrada e saída: convertemos seus pesos em cripto e sua cripto em pesos. A cripto vai direto para a sua conta de destino, sua carteira ou sua exchange, e os pesos para a sua conta bancária. Não guardamos saldo nem pedimos chaves privadas.' },
      { q: 'O que preciso para abrir uma conta?', a: 'Como pessoa, seu DNI (documento argentino) e seu CUIT ou CUIL (identificação fiscal). Como empresa, a razão social, o CUIT da empresa e os dados de quem a representa. Revisamos tudo antes da primeira operação.' },
      { q: 'Quanto custa?', a: 'O preço que você vê já inclui tudo. Não há taxas à parte nem custos de manutenção.' },
      { q: 'Quais moedas e redes vocês aceitam?', a: `Dólares digitais e outras criptomoedas em ${networkCount} redes, entre elas Stellar, Solana, Ethereum, Base, Tron e Polygon. Você escolhe a moeda e a rede ao criar a ordem, e o preço já inclui a conversão.` },
      { q: 'De quais contas posso transferir?', a: 'De qualquer banco ou carteira digital da Argentina, com uma conta no seu nome ou, se você opera como empresa, da empresa. Um pagamento com outro CUIT fica em revisão.' },
      { q: 'Para quais contas posso sacar?', a: 'Para um CBU, CVU ou alias com o seu CUIT, ou com o da empresa. Antes de vender, mostramos o titular.' },
      { q: 'Vocês têm API para empresas?', a: 'Sim. Pela sua conta você cria chaves para cotar e criar ordens pelo seu sistema, e escolhe para quais carteiras é possível enviar.' },
    ],
  },
  close: {
    title: 'Abra sua conta hoje',
    text: 'Pessoas e empresas. Você verifica sua identidade uma vez e já pode entrar e sair de cripto com pesos.',
    points: [
      { title: 'Verificação única', text: 'Documento e CUIT ou CUIL, e pronto.' },
      { title: 'Preço ao vivo', text: 'Tudo incluído, sem surpresas.' },
      { title: 'Sempre no seu nome', text: 'Você paga e recebe com as suas contas.' },
    ],
  },
  footer: {
    blurb: 'A rampa de entrada e saída entre pesos argentinos e cripto, para pessoas e empresas.',
    ramp: 'Rampa',
    onRamp: 'Entrada: pesos em cripto',
    offRamp: 'Saída: cripto em pesos',
    calculator: 'Cotação',
    business: 'Empresas',
    businessAccount: 'Conta de empresa',
    api: 'API',
    help: 'Ajuda',
    faq: 'Perguntas',
    contact: 'Contato',
    signin: 'Entrar',
    legal: 'Legal',
    terms: 'Termos e condições',
    privacy: 'Política de privacidade',
    aml: 'PLD e KYC',
    cookies: 'Cookies',
    risks: 'Aviso de riscos',
    withdrawal: 'Botão de arrependimento',
    consumer: 'Defesa do consumidor (Argentina): faça sua reclamação aqui',
    ownAccounts: 'Opere só com contas no seu nome.',
    disclaimer:
      'A Rampear é uma rampa de entrada e saída: não é um banco nem uma carteira e não guarda saldo. Os criptoativos não são moeda de curso legal, não são emitidos nem garantidos pelo Banco Central da Argentina e seu preço pode variar muito.',
    theme: 'Tema',
    live: 'Preços ao vivo',
    socials: 'Redes e contato',
    topLabel: 'Voltar ao topo',
  },
};

export const landingCopy: Record<Locale, LandingCopy> = { es, en, pt };
