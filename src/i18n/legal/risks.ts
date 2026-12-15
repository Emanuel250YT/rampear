import type { LegalTranslations } from '@/i18n/legal/types';

export const doc: LegalTranslations = {
  es: {
    title: 'Aviso de riesgos',
    summary: 'Operar con cripto tiene riesgos. Leé este aviso antes de crear una orden: explica los principales y qué parte de cada uno depende de vos.',
    sections: [
      {
        heading: 'Los precios cambian',
        body: [
          'El precio de las criptomonedas puede subir o bajar mucho en poco tiempo, incluso en minutos. Rampear fija el precio de cada orden al crearla, pero después de que recibís la cripto su valor en pesos puede cambiar, y podés perder parte o todo lo que pagaste.',
          'Los dólares digitales (stablecoins) buscan mantener un valor igual a un dólar estadounidense, pero pueden perder esa paridad, por un tiempo o de forma permanente, por problemas de su emisor, de sus reservas o del mercado.',
        ],
      },
      {
        heading: 'Las transferencias de cripto no se pueden revertir',
        body: [
          'Una transferencia de cripto no se puede deshacer. Si indicás una dirección equivocada, elegís una red distinta de la que usa tu cuenta de destino, o enviás una moneda o una red distinta de la que indica la orden, los fondos pueden perderse y Rampear no puede recuperarlos.',
          'Revisá siempre la dirección y la red antes de confirmar. Muchas billeteras y exchanges aceptan cada moneda solo en algunas redes.',
        ],
      },
      {
        heading: 'Redes, bancos, conversiones y demoras',
        body: [
          'Las redes de cripto pueden congestionarse o fallar, y sus costos pueden subir. Los bancos también pueden demorar las transferencias en pesos. Cualquiera de esas cosas puede demorar una orden.',
          'Algunas monedas y redes pasan por un paso de conversión. En esos casos el monto que depende de la conversión puede ser estimado hasta que se completa, y la conversión puede fallar: en una orden de salida, la cripto vuelve a la dirección de devolución que indicaste.',
          'Rampear trabaja con proveedores bancarios, de conversión y de infraestructura. Una falla de alguno de ellos puede demorar o pausar una orden en curso.',
        ],
      },
      {
        heading: 'Qué no es la cripto',
        body: [
          'Los criptoactivos no son moneda de curso legal en Argentina. No los emite ni los garantiza el Banco Central de la República Argentina (BCRA) ni ningún otro gobierno o autoridad, y no están cubiertos por el sistema de seguro de garantía de los depósitos.',
          'Rampear no guarda saldos: la cripto que comprás queda en tu cuenta de destino, bajo tu control o el de tu exchange, y no en Rampear.',
        ],
      },
      {
        heading: 'Las normas pueden cambiar',
        body: [
          'Las normas sobre criptoactivos cambian, en Argentina y en otros países. Un cambio puede limitar, encarecer o impedir algunas operaciones, o hacer que Rampear tenga que modificar o pausar el servicio.',
        ],
      },
      {
        heading: 'Lo que depende de vos',
        body: [
          {
            list: [
              'la seguridad de tu billetera o tu exchange, de tus claves privadas y frases de recuperación, y de tus dispositivos; Rampear nunca te las va a pedir;',
              'indicar bien la dirección, la red y las cuentas de cada orden;',
              'desconfiar de quien te pida comprar cripto para enviársela a otra persona o te prometa ganancias: es una forma común de estafa;',
              'pagar los impuestos que correspondan por tus operaciones.',
            ],
          },
        ],
      },
      {
        heading: 'No damos asesoramiento',
        body: [
          'Rampear no da asesoramiento de inversión, financiero ni fiscal. Nada de lo que publicamos en el sitio, en la app o en nuestros mensajes es una recomendación para comprar, vender o mantener cripto. Si necesitás asesoramiento, consultá a un profesional.',
        ],
      },
    ],
  },
  en: {
    title: 'Risk disclosure',
    summary: 'Trading crypto carries risks. Read this disclosure before you create an order: it explains the main ones and which part of each depends on you.',
    sections: [
      {
        heading: 'Prices change',
        body: [
          'The price of cryptocurrencies can rise or fall sharply in a short time, even within minutes. Rampear fixes the price of each order when it is created, but after you receive the crypto its value in pesos can change, and you can lose part or all of what you paid.',
          'Digital dollars (stablecoins) aim to keep a value equal to one US dollar, but they can lose that peg, for a while or permanently, because of problems with their issuer, their reserves or the market.',
        ],
      },
      {
        heading: 'Crypto transfers cannot be reversed',
        body: [
          'A crypto transfer cannot be undone. If you give a wrong address, choose a network other than the one your destination account uses, or send a coin or network other than the one the order shows, the funds can be lost and Rampear cannot recover them.',
          'Always check the address and the network before you confirm. Many wallets and exchanges accept each coin only on some networks.',
        ],
      },
      {
        heading: 'Networks, banks, conversions and delays',
        body: [
          'Crypto networks can become congested or fail, and their fees can rise. Banks can also delay peso transfers. Any of these can delay an order.',
          'Some coins and networks go through a conversion step. In those cases the amount that depends on the conversion may be an estimate until the conversion completes, and the conversion can fail: in an off-ramp order, the crypto goes back to the refund address you gave.',
          'Rampear works with banking, conversion and infrastructure providers. A failure at any of them can delay or pause an order in progress.',
        ],
      },
      {
        heading: 'What crypto is not',
        body: [
          'Crypto assets are not legal tender in Argentina. They are not issued or guaranteed by the Central Bank of Argentina (BCRA) or by any other government or authority, and they are not covered by the deposit guarantee scheme.',
          'Rampear holds no balances: the crypto you buy stays in your destination account, under your control or your exchange’s, not at Rampear.',
        ],
      },
      {
        heading: 'Rules can change',
        body: [
          'Rules on crypto assets change, in Argentina and in other countries. A change can limit, raise the cost of or prevent some trades, or require Rampear to modify or pause the service.',
        ],
      },
      {
        heading: 'What depends on you',
        body: [
          {
            list: [
              'the security of your wallet or exchange, your private keys and recovery phrases, and your devices; Rampear will never ask for them;',
              'giving the right address, network and accounts for each order;',
              'being wary of anyone who asks you to buy crypto and send it to someone else, or who promises you profits: it is a common scam;',
              'paying the taxes that apply to your trades.',
            ],
          },
        ],
      },
      {
        heading: 'We do not give advice',
        body: [
          'Rampear does not give investment, financial or tax advice. Nothing we publish on the site, in the app or in our messages is a recommendation to buy, sell or hold crypto. If you need advice, consult a professional.',
        ],
      },
    ],
  },
  pt: {
    title: 'Aviso de riscos',
    summary: 'Operar com cripto tem riscos. Leia este aviso antes de criar uma ordem: ele explica os principais e qual parte de cada um depende de você.',
    sections: [
      {
        heading: 'Os preços mudam',
        body: [
          'O preço das criptomoedas pode subir ou cair muito em pouco tempo, até em minutos. A Rampear fixa o preço de cada ordem ao criá-la, mas depois que você recebe a cripto o valor dela em pesos pode mudar, e você pode perder parte ou tudo o que pagou.',
          'Os dólares digitais (stablecoins) buscam manter um valor igual a um dólar americano, mas podem perder essa paridade, por um tempo ou de forma permanente, por problemas do emissor, das reservas ou do mercado.',
        ],
      },
      {
        heading: 'As transferências de cripto não podem ser revertidas',
        body: [
          'Uma transferência de cripto não pode ser desfeita. Se você informar um endereço errado, escolher uma rede diferente da que a sua conta de destino usa, ou enviar uma moeda ou rede diferente da indicada na ordem, os fundos podem ser perdidos e a Rampear não consegue recuperá-los.',
          'Confira sempre o endereço e a rede antes de confirmar. Muitas carteiras e exchanges aceitam cada moeda somente em algumas redes.',
        ],
      },
      {
        heading: 'Redes, bancos, conversões e atrasos',
        body: [
          'As redes de cripto podem ficar congestionadas ou falhar, e suas taxas podem subir. Os bancos também podem atrasar as transferências em pesos. Qualquer uma dessas coisas pode atrasar uma ordem.',
          'Algumas moedas e redes passam por uma etapa de conversão. Nesses casos, o valor que depende da conversão pode ser estimado até que ela seja concluída, e a conversão pode falhar: em uma ordem de saída, a cripto volta para o endereço de devolução que você informou.',
          'A Rampear trabalha com provedores bancários, de conversão e de infraestrutura. Uma falha em qualquer um deles pode atrasar ou pausar uma ordem em andamento.',
        ],
      },
      {
        heading: 'O que a cripto não é',
        body: [
          'Os criptoativos não são moeda de curso legal na Argentina. Não são emitidos nem garantidos pelo Banco Central da República Argentina (BCRA) nem por nenhum outro governo ou autoridade, e não são cobertos pelo sistema de garantia de depósitos.',
          'A Rampear não guarda saldos: a cripto que você compra fica na sua conta de destino, sob o seu controle ou o da sua exchange, e não na Rampear.',
        ],
      },
      {
        heading: 'As normas podem mudar',
        body: [
          'As normas sobre criptoativos mudam, na Argentina e em outros países. Uma mudança pode limitar, encarecer ou impedir algumas operações, ou fazer com que a Rampear precise modificar ou pausar o serviço.',
        ],
      },
      {
        heading: 'O que depende de você',
        body: [
          {
            list: [
              'a segurança da sua carteira ou exchange, das suas chaves privadas e frases de recuperação, e dos seus dispositivos; a Rampear nunca vai pedi-las;',
              'informar corretamente o endereço, a rede e as contas de cada ordem;',
              'desconfiar de quem pedir que você compre cripto para enviá-la a outra pessoa ou prometer ganhos: é um golpe comum;',
              'pagar os impostos que se aplicam às suas operações.',
            ],
          },
        ],
      },
      {
        heading: 'Não damos assessoria',
        body: [
          'A Rampear não dá assessoria de investimento, financeira nem fiscal. Nada do que publicamos no site, no app ou nas nossas mensagens é uma recomendação para comprar, vender ou manter cripto. Se precisar de assessoria, consulte um profissional.',
        ],
      },
    ],
  },
};
