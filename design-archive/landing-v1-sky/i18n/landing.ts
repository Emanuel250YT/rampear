import type { Locale } from '@/i18n/locales';

/*
 * Every word of the landing (home page, nav and footer) in each language. Copy rules: Rampear is a
 * ramp, never a wallet (no balance); marketing copy says "crypto" or "US$", never a token name; no
 * provider is named. A heading with a highlighted word is [before, highlighted, after].
 */
type Highlighted = readonly [string, string, string];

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
    lines: readonly [string, string];
    lead: string;
    miniIn: readonly [string, string];
    miniOut: readonly [string, string];
    priceLabel: string;
    live: string;
    buySuffix: string;
    sell: string;
    updated: string;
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
    lanes: readonly { name: string; flow: string; steps: readonly { title: string; text: string }[] }[];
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
  close: { title: string; text: string };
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
    lines: ['Pesos a cripto', 'Cripto a pesos'],
    lead: 'La rampa de entrada y salida para personas y empresas en Argentina. Transferís pesos y recibís cripto en tu cuenta de destino, o enviás cripto y cobrás en tu banco.',
    miniIn: ['Entrás con una transferencia', 'Desde una cuenta a tu nombre'],
    miniOut: ['Salís a tu CBU, CVU o alias', 'Siempre a tu nombre'],
    priceLabel: 'Dólar cripto',
    live: 'En vivo',
    buySuffix: 'entrada',
    sell: 'Salida',
    updated: 'Actualizado',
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
    heading: ['Una rampa, ', 'dos sentidos', ''],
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
      { q: '¿Qué monedas y redes aceptan?', a: 'Dólares digitales y otras criptomonedas en muchas redes, como Tron, Ethereum, Solana, Base o Polygon. Elegís la moneda y la red al crear la orden, y el precio ya incluye la conversión.' },
      { q: '¿Desde qué cuentas puedo transferir?', a: 'Desde cualquier banco o billetera virtual de Argentina, con una cuenta a tu nombre o, si operás como empresa, de la empresa. Un pago con otro CUIT queda en revisión.' },
      { q: '¿A qué cuentas puedo retirar?', a: 'A un CBU, CVU o alias con tu CUIT, o con el de la empresa. Antes de vender te mostramos el titular.' },
      { q: '¿Tienen API para empresas?', a: 'Sí. Desde tu cuenta creás claves para cotizar y crear órdenes desde tu sistema, y elegís a qué billeteras se puede enviar.' },
    ],
  },
  close: {
    title: 'Abrí tu cuenta hoy',
    text: 'Personas y empresas. Verificás tu identidad una vez y ya podés entrar y salir de cripto con pesos.',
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
    lines: ['Pesos to crypto', 'Crypto to pesos'],
    lead: 'The on-ramp and off-ramp for people and businesses in Argentina. Transfer pesos and receive crypto in your destination account, or send crypto and get paid in your bank.',
    miniIn: ['You start with a bank transfer', 'From an account in your name'],
    miniOut: ['You cash out to your CBU, CVU or alias', 'Always in your name'],
    priceLabel: 'Crypto dollar',
    live: 'Live',
    buySuffix: 'on-ramp',
    sell: 'Off-ramp',
    updated: 'Updated',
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
    heading: ['One ramp, ', 'two ways', ''],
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
      { q: 'Which coins and networks do you accept?', a: 'Digital dollars and other cryptocurrencies on many networks, such as Tron, Ethereum, Solana, Base or Polygon. You pick the coin and network when you create the order, and the price already includes the conversion.' },
      { q: 'Which accounts can I transfer from?', a: 'From any bank or digital wallet in Argentina, with an account in your name or, if you trade as a business, the company’s. A payment from another CUIT is held for review.' },
      { q: 'Which accounts can I withdraw to?', a: 'To a CBU, CVU or alias under your CUIT, or the company’s. Before you sell, we show you the account holder.' },
      { q: 'Do you have an API for businesses?', a: 'Yes. From your account you create keys to quote and create orders from your system, and you choose which wallets it can send to.' },
    ],
  },
  close: {
    title: 'Open your account today',
    text: 'People and businesses. Verify your identity once and you can move between pesos and crypto.',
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
    lines: ['Pesos em cripto', 'Cripto em pesos'],
    lead: 'A rampa de entrada e saída para pessoas e empresas na Argentina. Você transfere pesos e recebe cripto na sua conta de destino, ou envia cripto e recebe no seu banco.',
    miniIn: ['Você entra com uma transferência', 'De uma conta no seu nome'],
    miniOut: ['Você sai para o seu CBU, CVU ou alias', 'Sempre no seu nome'],
    priceLabel: 'Dólar cripto',
    live: 'Ao vivo',
    buySuffix: 'entrada',
    sell: 'Saída',
    updated: 'Atualizado',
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
    heading: ['Uma rampa, ', 'dois sentidos', ''],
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
      { q: 'Quais moedas e redes vocês aceitam?', a: 'Dólares digitais e outras criptomoedas em muitas redes, como Tron, Ethereum, Solana, Base ou Polygon. Você escolhe a moeda e a rede ao criar a ordem, e o preço já inclui a conversão.' },
      { q: 'De quais contas posso transferir?', a: 'De qualquer banco ou carteira digital da Argentina, com uma conta no seu nome ou, se você opera como empresa, da empresa. Um pagamento com outro CUIT fica em revisão.' },
      { q: 'Para quais contas posso sacar?', a: 'Para um CBU, CVU ou alias com o seu CUIT, ou com o da empresa. Antes de vender, mostramos o titular.' },
      { q: 'Vocês têm API para empresas?', a: 'Sim. Pela sua conta você cria chaves para cotar e criar ordens pelo seu sistema, e escolhe para quais carteiras é possível enviar.' },
    ],
  },
  close: {
    title: 'Abra sua conta hoje',
    text: 'Pessoas e empresas. Você verifica sua identidade uma vez e já pode entrar e sair de cripto com pesos.',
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
  },
};

export const landingCopy: Record<Locale, LandingCopy> = { es, en, pt };
