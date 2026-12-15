import type { LegalTranslations } from '@/i18n/legal/types';

export const doc: LegalTranslations = {
  es: {
    title: 'Términos y condiciones',
    summary: 'Las reglas para usar Rampear, la rampa de entrada y salida entre pesos y cripto. Leelas antes de abrir tu cuenta: al crearla, las aceptás.',
    sections: [
      {
        heading: 'Qué es Rampear y qué no es',
        body: [
          'Rampear es una rampa de entrada y salida entre pesos argentinos (ARS) y cripto, para personas y empresas en Argentina. Con una orden de entrada transferís pesos y recibís cripto en tu cuenta de destino. Con una orden de salida enviás cripto y recibís pesos en tu cuenta bancaria o virtual.',
          'Rampear no es una billetera, un banco ni una cuenta de exchange. No guarda saldos de clientes: cada orden empieza y termina en cuentas tuyas. Nunca te vamos a pedir tus claves privadas.',
          'Estos términos, junto con la política de privacidad, la política de prevención de lavado de activos y verificación de identidad, la política de cookies y el aviso de riesgos, forman el acuerdo entre vos y Rampear. Al crear tu cuenta declarás que los leíste y que los aceptás.',
        ],
      },
      {
        heading: 'Quién puede usar Rampear',
        body: [
          'Podés usar Rampear si cumplís todas estas condiciones:',
          {
            list: [
              'sos mayor de 18 años y tenés capacidad legal para contratar;',
              'residís en Argentina o tenés CUIT o CUIL argentino;',
              'operás en tu propio nombre o, en una cuenta de empresa, en nombre de una empresa que representás con facultades suficientes.',
            ],
          },
          'Cada cuenta es de una sola persona o empresa. Las cuentas bancarias y virtuales que uses tienen que estar a tu nombre o, en una cuenta de empresa, a nombre de la empresa, y la cuenta de destino de la cripto tiene que ser tuya. No podés operar para terceros ni prestar tu cuenta.',
        ],
      },
      {
        heading: 'Tu cuenta y la verificación de identidad',
        body: [
          'Podés registrarte con tu email, que verificamos, o con el inicio de sesión único que ofrecemos en la pantalla de ingreso. Tenés que dar datos verdaderos, completos y actualizados. Cuidá el acceso a tu cuenta y avisanos enseguida si creés que otra persona entró en ella.',
          'Antes de tu primera orden verificamos tu identidad. Como persona, te pedimos nombre completo, DNI, CUIT o CUIL y fecha de nacimiento, y una validación de documento y selfie con un proveedor de verificación de identidad. Como empresa, te pedimos la razón social, el CUIT de la empresa y los datos y el documento de quien la representa.',
          'Algunos casos pasan a revisión manual de un operador, por ejemplo si los datos no coinciden. Podemos pedirte información o documentación adicional, y no abrir una cuenta que no podamos verificar. El detalle está en la política de prevención de lavado de activos y verificación de identidad.',
          'Las empresas pueden usar la API de Rampear con claves que crean y revocan desde su cuenta. La cripto de las órdenes creadas por la API se envía solo a direcciones que la empresa autorizó en su cuenta. La empresa responde por el uso de sus claves y tiene que revocarlas si quedan expuestas.',
        ],
      },
      {
        heading: 'Órdenes, precio y límites',
        body: [
          'Cada orden tiene un único precio con todo incluido: el margen de Rampear y, cuando corresponde, el costo de conversión. No hay comisiones aparte ni costos de mantenimiento. El precio se fija al crear la orden y vale por un tiempo limitado, que ves en la orden.',
          'Orden de entrada (pesos a cripto): creás la orden, transferís el monto exacto en pesos desde una cuenta bancaria o virtual a tu nombre a la cuenta de recaudación de Rampear, y te enviamos la cripto a la dirección de destino que indicaste, en tu billetera o tu exchange.',
          'Orden de salida (cripto a pesos): creás la orden, enviás la cripto a la dirección de depósito que te mostramos, y te transferimos los pesos a un CBU, CVU o alias a tu nombre. Antes de confirmar te mostramos el titular de esa cuenta.',
          'Operamos con dólares digitales (stablecoins) y otras criptomonedas en muchas redes, como Tron, Ethereum, Solana, Base y Polygon. Algunas monedas y redes pasan por un paso de conversión, cuyo costo ya está incluido en el precio. En esos casos, el monto que depende de la conversión puede ser estimado hasta que se completa: te lo indicamos antes de confirmar.',
          'Cada orden tiene un monto mínimo y uno máximo, que ves en la app antes de operar. Las cuentas de empresa tienen límites más altos. Podemos ajustar los límites de una cuenta por razones de riesgo o de cumplimiento normativo.',
        ],
      },
      {
        heading: 'Vencimiento, pagos con diferencias y devoluciones',
        body: [
          'Una orden de entrada vence si el pago exacto no llega dentro del plazo de la orden. Si el pago llega tarde, por un monto distinto o desde una cuenta de otro CUIT, la orden no se ejecuta automáticamente: queda en revisión. Si después de la revisión no corresponde completarla, te devolvemos el dinero a la cuenta de origen.',
          'Los pagos que rechazamos se devuelven siempre a la cuenta de origen, nunca a la de un tercero, salvo que una autoridad competente ordene otra cosa o la ley nos obligue a retenerlos.',
          'En una orden de salida, si la cripto llega tarde o por un monto distinto, la orden también queda en revisión. Para las monedas y redes que pasan por una conversión te pedimos una dirección tuya en esa red para devoluciones: si la conversión falla, la cripto vuelve ahí.',
          'Una orden ya ejecutada no se puede deshacer: el precio quedó fijado al crearla y los pesos o la cripto ya se enviaron.',
        ],
      },
      {
        heading: 'Tus responsabilidades y usos prohibidos',
        body: [
          'Sos responsable de:',
          {
            list: [
              'indicar bien la dirección y la red de destino: las transferencias de cripto son irreversibles y Rampear no puede recuperar fondos enviados a una dirección o red equivocada que vos indicaste;',
              'enviar la cripto solo en la moneda y la red que indica la orden;',
              'transferir el monto exacto y solo desde cuentas propias;',
              'la seguridad de tu billetera, tu exchange y tus dispositivos;',
              'tus obligaciones fiscales por las operaciones que hagas.',
            ],
          },
          'No podés usar Rampear para:',
          {
            list: [
              'mover fondos de terceros u operar por cuenta de otra persona;',
              'cometer fraude o engañar a otras personas, incluidas las estafas en las que se le pide a alguien que compre cripto para enviársela a un tercero;',
              'actividades ilegales, incluidos el lavado de activos y el financiamiento del terrorismo;',
              'operar si vos, tu empresa o quien la controla figuran en listas de sanciones aplicables, o si actuás en nombre de alguien que figura en ellas;',
              'interferir con el sitio, la app o la API, intentar accesos no autorizados o automatizar el uso por fuera de la API.',
            ],
          },
          'Si detectamos un uso prohibido podemos rechazar o cancelar órdenes, suspender la cuenta e informar a las autoridades cuando la ley lo exija.',
        ],
      },
      {
        heading: 'Disponibilidad del servicio y responsabilidad',
        body: [
          'Trabajamos para que Rampear funcione siempre, pero no podemos garantizar un servicio sin interrupciones. Puede haber pausas por mantenimiento, por fallas de bancos, de redes de cripto o de proveedores, o por razones de seguridad o de cumplimiento normativo. Las demoras de los bancos y de las redes pueden alargar los tiempos de una orden.',
          'Rampear no responde por:',
          {
            list: [
              'errores en los datos que vos indicaste, como una dirección o una red de destino equivocadas;',
              'los cambios de precio de la cripto antes de que crees una orden o después de que recibas la cripto;',
              'fallas de bancos, redes de cripto u otros terceros que estén fuera de nuestro control razonable y no se deban a una falta nuestra;',
              'pérdidas causadas por el acceso de otras personas a tu billetera, tu exchange, tus dispositivos o tu cuenta, cuando no se deban a una falla nuestra.',
            ],
          },
          'Nada de lo anterior limita tu derecho a reclamar por daños causados por culpa o dolo de Rampear, ni los derechos que te da la Ley 24.240 de Defensa del Consumidor.',
        ],
      },
      {
        heading: 'Suspensión, cierre de la cuenta y cambios en estos términos',
        body: [
          'Podemos rechazar, pausar o cancelar órdenes, y suspender o cerrar cuentas, por razones de cumplimiento normativo, de seguridad o de prevención de fraude, o si no cumplís estos términos. Cuando la ley lo permita, te vamos a informar el motivo. Si una cuenta se cierra con una orden en curso, la completamos o devolvemos los fondos por el mismo medio por el que llegaron, salvo que una autoridad competente ordene otra cosa.',
          'Podés cerrar tu cuenta cuando quieras, pidiéndolo a través de la dirección de contacto que figura al final de esta página. Conservamos los datos que la ley nos obliga a guardar, como explica la política de privacidad. Dentro de los 10 días corridos desde que aceptaste estos términos también podés revocar el contrato sin costo y sin dar motivos, como explica la página del botón de arrepentimiento.',
          'Podemos cambiar estos términos. Te avisamos por email y en el sitio antes de que los cambios entren en vigencia. Si no estás de acuerdo, podés cerrar tu cuenta antes de esa fecha; si seguís usando Rampear después, se aplican los nuevos términos. Los cambios no afectan las órdenes ya creadas.',
        ],
      },
      {
        heading: 'Propiedad intelectual, ley aplicable y reclamos',
        body: [
          'La marca Rampear, el sitio, la app, la API y sus contenidos pertenecen a Rampear o a quienes le otorgaron licencia. Podés usarlos solo para operar con Rampear según estos términos; no podés copiarlos, modificarlos ni usarlos con otro fin sin autorización.',
          'Estos términos se rigen por las leyes de la República Argentina. Si sos consumidor, conservás todos los derechos de la Ley 24.240 de Defensa del Consumidor y son competentes los tribunales de tu domicilio; no te obligamos a ir a un arbitraje. Si usás Rampear como empresa y la relación no es de consumo, son competentes los tribunales ordinarios del domicilio legal de Rampear.',
          'Si tenés un problema, escribinos a través de la dirección de contacto que figura al final de esta página. También podés reclamar ante el sistema nacional de defensa del consumidor, por ejemplo en la Ventanilla Única Federal de Defensa del Consumidor, o ante la autoridad de defensa del consumidor de tu provincia o municipio.',
        ],
      },
    ],
  },
  en: {
    title: 'Terms and conditions',
    summary: 'The rules for using Rampear, the on-ramp and off-ramp between Argentine pesos and crypto. Read them before you open your account: by creating it, you accept them.',
    sections: [
      {
        heading: 'What Rampear is and what it is not',
        body: [
          'Rampear is an on-ramp and off-ramp between Argentine pesos (ARS) and crypto, for people and businesses in Argentina. With an on-ramp order you transfer pesos and receive crypto in your destination account. With an off-ramp order you send crypto and receive pesos in your bank or virtual account.',
          'Rampear is not a wallet, a bank or an exchange account. It holds no customer balances: every order starts and ends in accounts of yours. We will never ask for your private keys.',
          'These terms, together with the privacy policy, the AML and KYC policy, the cookie policy and the risk disclosure, form the agreement between you and Rampear. By creating your account you confirm that you have read and accept them.',
        ],
      },
      {
        heading: 'Who can use Rampear',
        body: [
          'You can use Rampear if you meet all of these conditions:',
          {
            list: [
              'you are 18 or older and have the legal capacity to enter into contracts;',
              'you live in Argentina or have an Argentine CUIT or CUIL (tax ID);',
              'you act in your own name or, in a business account, on behalf of a business you represent with sufficient authority.',
            ],
          },
          'Each account belongs to a single person or business. The bank and virtual accounts you use must be in your name or, in a business account, in the business’s name, and the destination account for the crypto must be yours. You may not trade for third parties or lend your account.',
        ],
      },
      {
        heading: 'Your account and identity verification',
        body: [
          'You can sign up with your email, which we verify, or with the single sign-on we offer on the sign-in screen. You must give true, complete and up-to-date information. Keep access to your account safe and tell us right away if you think someone else has accessed it.',
          'Before your first order we verify your identity. As a person, we ask for your full name, DNI (Argentine ID), CUIT or CUIL and date of birth, and a document and selfie check with an identity verification provider. As a business, we ask for the legal name, the company’s CUIT and the details and ID document of its representative.',
          'Some cases go to manual review by an operator, for example when the details do not match. We may ask you for more information or documents, and we may decline to open an account we cannot verify. The details are in the AML and KYC policy.',
          'Businesses can use the Rampear API with keys they create and revoke from their account. Crypto from orders created through the API is sent only to addresses the business authorized in its account. The business is responsible for the use of its keys and must revoke them if they are exposed.',
        ],
      },
      {
        heading: 'Orders, price and limits',
        body: [
          'Each order has a single all-in price: it includes Rampear’s margin and, where it applies, the conversion cost. There are no separate fees or maintenance costs. The price is fixed when you create the order and is valid for a limited time, shown in the order.',
          'On-ramp order (pesos to crypto): you create the order, transfer the exact amount of pesos from a bank or virtual account in your name to Rampear’s collection account, and we send the crypto to the destination address you gave, in your wallet or your exchange.',
          'Off-ramp order (crypto to pesos): you create the order, send the crypto to the deposit address we show you, and we transfer the pesos to a CBU, CVU or alias in your name. Before you confirm, we show you the holder of that account.',
          'We handle digital dollars (stablecoins) and other cryptocurrencies on many networks, such as Tron, Ethereum, Solana, Base and Polygon. Some coins and networks go through a conversion step, whose cost is already included in the price. In those cases, the amount that depends on the conversion may be an estimate until the conversion completes: we tell you before you confirm.',
          'Each order has a minimum and a maximum amount, shown in the app before you trade. Business accounts have higher limits. We may adjust an account’s limits for risk or compliance reasons.',
        ],
      },
      {
        heading: 'Expiry, mismatched payments and refunds',
        body: [
          'An on-ramp order expires if the exact payment does not arrive within the order’s time limit. If the payment arrives late, for a different amount or from an account with another CUIT, the order is not executed automatically: it is held for review. If, after the review, the order should not be completed, we refund the money to the origin account.',
          'Payments we reject are always refunded to the origin account, never to a third party’s account, unless a competent authority orders otherwise or the law requires us to hold them.',
          'In an off-ramp order, if the crypto arrives late or for a different amount, the order is also held for review. For coins and networks that go through a conversion we ask for an address of yours on that network for refunds: if the conversion fails, the crypto goes back there.',
          'An order that has already been executed cannot be undone: its price was fixed when it was created and the pesos or the crypto have already been sent.',
        ],
      },
      {
        heading: 'Your responsibilities and prohibited uses',
        body: [
          'You are responsible for:',
          {
            list: [
              'giving the right destination address and network: crypto transfers are irreversible and Rampear cannot recover funds sent to a wrong address or network that you gave;',
              'sending crypto only in the coin and on the network the order shows;',
              'transferring the exact amount and only from your own accounts;',
              'the security of your wallet, your exchange and your devices;',
              'your tax obligations for the trades you make.',
            ],
          },
          'You may not use Rampear to:',
          {
            list: [
              'move third-party funds or trade on behalf of another person;',
              'commit fraud or deceive other people, including scams in which someone is asked to buy crypto and send it to a third party;',
              'carry out illegal activities, including money laundering and terrorist financing;',
              'trade if you, your business or whoever controls it appears on applicable sanctions lists, or if you act on behalf of someone who does;',
              'interfere with the site, the app or the API, attempt unauthorized access or automate use outside the API.',
            ],
          },
          'If we detect a prohibited use we may reject or cancel orders, suspend the account and report to the authorities when the law requires it.',
        ],
      },
      {
        heading: 'Service availability and liability',
        body: [
          'We work to keep Rampear running at all times, but we cannot guarantee uninterrupted service. There may be pauses for maintenance, for failures of banks, crypto networks or providers, or for security or compliance reasons. Delays at banks and networks can lengthen the time an order takes.',
          'Rampear is not liable for:',
          {
            list: [
              'errors in the details you gave, such as a wrong destination address or network;',
              'changes in the price of crypto before you create an order or after you receive the crypto;',
              'failures of banks, crypto networks or other third parties that are beyond our reasonable control and are not caused by a fault of ours;',
              'losses caused by other people accessing your wallet, your exchange, your devices or your account, when they are not caused by a failure of ours.',
            ],
          },
          'Nothing above limits your right to claim for damage caused by Rampear’s negligence or wilful misconduct, or the rights Argentine Consumer Protection Law 24.240 gives you.',
        ],
      },
      {
        heading: 'Suspension, account closure and changes to these terms',
        body: [
          'We may reject, pause or cancel orders, and suspend or close accounts, for compliance, security or fraud-prevention reasons, or if you do not comply with these terms. Where the law allows it, we will tell you why. If an account is closed with an order in progress, we either complete it or return the funds the same way they arrived, unless a competent authority orders otherwise.',
          'You can close your account at any time by asking through the contact address at the end of this page. We keep the data the law requires us to keep, as the privacy policy explains. Within 10 calendar days of accepting these terms you can also cancel the contract at no cost and without giving reasons, as the cancellation (right of withdrawal) page explains.',
          'We may change these terms. We will notify you by email and on the site before the changes take effect. If you do not agree, you can close your account before that date; if you keep using Rampear afterwards, the new terms apply. Changes do not affect orders already created.',
        ],
      },
      {
        heading: 'Intellectual property, governing law and complaints',
        body: [
          'The Rampear brand, the site, the app, the API and their content belong to Rampear or its licensors. You may use them only to trade with Rampear under these terms; you may not copy, modify or use them for any other purpose without permission.',
          'These terms are governed by the laws of the Argentine Republic. If you are a consumer, you keep all the rights of Consumer Protection Law 24.240 and the courts of your domicile have jurisdiction; we do not force you into arbitration. If you use Rampear as a business and the relationship is not a consumer relationship, the ordinary courts of Rampear’s legal domicile have jurisdiction.',
          'If you have a problem, write to us through the contact address at the end of this page. You can also file a complaint with Argentina’s national consumer protection system, for example through the Federal Single Window for Consumer Protection (Ventanilla Única Federal de Defensa del Consumidor), or with the consumer protection authority of your province or municipality.',
        ],
      },
    ],
  },
  pt: {
    title: 'Termos e condições',
    summary: 'As regras para usar a Rampear, a rampa de entrada e saída entre pesos argentinos e cripto. Leia antes de abrir sua conta: ao criá-la, você as aceita.',
    sections: [
      {
        heading: 'O que a Rampear é e o que não é',
        body: [
          'A Rampear é uma rampa de entrada e saída entre pesos argentinos (ARS) e cripto, para pessoas e empresas na Argentina. Com uma ordem de entrada você transfere pesos e recebe cripto na sua conta de destino. Com uma ordem de saída você envia cripto e recebe pesos na sua conta bancária ou virtual.',
          'A Rampear não é uma carteira, um banco nem uma conta de exchange. Não guarda saldos de clientes: cada ordem começa e termina em contas suas. Nunca vamos pedir suas chaves privadas.',
          'Estes termos, junto com a política de privacidade, a política de PLD e KYC, a política de cookies e o aviso de riscos, formam o acordo entre você e a Rampear. Ao criar sua conta, você declara que os leu e que os aceita.',
        ],
      },
      {
        heading: 'Quem pode usar a Rampear',
        body: [
          'Você pode usar a Rampear se cumprir todas estas condições:',
          {
            list: [
              'tem 18 anos ou mais e capacidade legal para contratar;',
              'mora na Argentina ou tem CUIT ou CUIL (identificação fiscal) argentino;',
              'opera em seu próprio nome ou, em uma conta de empresa, em nome de uma empresa que você representa com poderes suficientes.',
            ],
          },
          'Cada conta pertence a uma única pessoa ou empresa. As contas bancárias e virtuais que você usar precisam estar no seu nome ou, em uma conta de empresa, no nome da empresa, e a conta de destino da cripto precisa ser sua. Você não pode operar para terceiros nem emprestar sua conta.',
        ],
      },
      {
        heading: 'Sua conta e a verificação de identidade',
        body: [
          'Você pode se cadastrar com seu email, que verificamos, ou com o login único que oferecemos na tela de acesso. Você precisa informar dados verdadeiros, completos e atualizados. Proteja o acesso à sua conta e avise-nos imediatamente se achar que outra pessoa entrou nela.',
          'Antes da sua primeira ordem verificamos sua identidade. Como pessoa, pedimos nome completo, DNI (documento argentino), CUIT ou CUIL e data de nascimento, e uma validação de documento e selfie com um provedor de verificação de identidade. Como empresa, pedimos a razão social, o CUIT da empresa e os dados e o documento de quem a representa.',
          'Alguns casos passam por revisão manual de um operador, por exemplo quando os dados não coincidem. Podemos pedir informações ou documentos adicionais e não abrir uma conta que não conseguimos verificar. Os detalhes estão na política de PLD e KYC.',
          'As empresas podem usar a API da Rampear com chaves que criam e revogam na própria conta. A cripto das ordens criadas pela API é enviada somente para endereços que a empresa autorizou na sua conta. A empresa responde pelo uso das suas chaves e deve revogá-las se forem expostas.',
        ],
      },
      {
        heading: 'Ordens, preço e limites',
        body: [
          'Cada ordem tem um preço único com tudo incluído: a margem da Rampear e, quando se aplica, o custo de conversão. Não há taxas à parte nem custos de manutenção. O preço é fixado ao criar a ordem e vale por um tempo limitado, que aparece na ordem.',
          'Ordem de entrada (pesos para cripto): você cria a ordem, transfere o valor exato em pesos de uma conta bancária ou virtual no seu nome para a conta de recebimento da Rampear, e enviamos a cripto para o endereço de destino que você informou, na sua carteira ou na sua exchange.',
          'Ordem de saída (cripto para pesos): você cria a ordem, envia a cripto para o endereço de depósito que mostramos, e transferimos os pesos para um CBU, CVU ou alias no seu nome. Antes de confirmar, mostramos o titular dessa conta.',
          'Operamos com dólares digitais (stablecoins) e outras criptomoedas em muitas redes, como Tron, Ethereum, Solana, Base e Polygon. Algumas moedas e redes passam por uma etapa de conversão, cujo custo já está incluído no preço. Nesses casos, o valor que depende da conversão pode ser estimado até que ela seja concluída: informamos isso antes de você confirmar.',
          'Cada ordem tem um valor mínimo e um máximo, que aparecem no app antes de operar. As contas de empresa têm limites mais altos. Podemos ajustar os limites de uma conta por motivos de risco ou de conformidade.',
        ],
      },
      {
        heading: 'Vencimento, pagamentos com diferenças e devoluções',
        body: [
          'Uma ordem de entrada vence se o pagamento exato não chegar dentro do prazo da ordem. Se o pagamento chegar atrasado, com um valor diferente ou de uma conta com outro CUIT, a ordem não é executada automaticamente: fica em revisão. Se, depois da revisão, não for o caso de concluí-la, devolvemos o dinheiro para a conta de origem.',
          'Os pagamentos que rejeitamos são sempre devolvidos para a conta de origem, nunca para a conta de um terceiro, salvo se uma autoridade competente ordenar outra coisa ou a lei nos obrigar a retê-los.',
          'Em uma ordem de saída, se a cripto chegar atrasada ou com um valor diferente, a ordem também fica em revisão. Para moedas e redes que passam por uma conversão, pedimos um endereço seu nessa rede para devoluções: se a conversão falhar, a cripto volta para ele.',
          'Uma ordem já executada não pode ser desfeita: o preço foi fixado ao criá-la e os pesos ou a cripto já foram enviados.',
        ],
      },
      {
        heading: 'Suas responsabilidades e usos proibidos',
        body: [
          'Você é responsável por:',
          {
            list: [
              'informar corretamente o endereço e a rede de destino: as transferências de cripto são irreversíveis e a Rampear não consegue recuperar fundos enviados para um endereço ou rede errados que você informou;',
              'enviar a cripto somente na moeda e na rede indicadas na ordem;',
              'transferir o valor exato e somente de contas próprias;',
              'a segurança da sua carteira, da sua exchange e dos seus dispositivos;',
              'suas obrigações fiscais pelas operações que fizer.',
            ],
          },
          'Você não pode usar a Rampear para:',
          {
            list: [
              'movimentar fundos de terceiros ou operar por conta de outra pessoa;',
              'cometer fraude ou enganar outras pessoas, incluindo golpes em que se pede a alguém que compre cripto para enviá-la a um terceiro;',
              'atividades ilegais, incluindo lavagem de dinheiro e financiamento do terrorismo;',
              'operar se você, sua empresa ou quem a controla constar em listas de sanções aplicáveis, ou se você agir em nome de alguém que conste nelas;',
              'interferir no site, no app ou na API, tentar acessos não autorizados ou automatizar o uso fora da API.',
            ],
          },
          'Se detectarmos um uso proibido, podemos rejeitar ou cancelar ordens, suspender a conta e informar as autoridades quando a lei exigir.',
        ],
      },
      {
        heading: 'Disponibilidade do serviço e responsabilidade',
        body: [
          'Trabalhamos para que a Rampear funcione sempre, mas não podemos garantir um serviço sem interrupções. Pode haver pausas para manutenção, por falhas de bancos, de redes de cripto ou de provedores, ou por motivos de segurança ou de conformidade. Atrasos de bancos e de redes podem aumentar o tempo de uma ordem.',
          'A Rampear não responde por:',
          {
            list: [
              'erros nos dados que você informou, como um endereço ou uma rede de destino errados;',
              'as variações de preço da cripto antes de você criar uma ordem ou depois de receber a cripto;',
              'falhas de bancos, redes de cripto ou outros terceiros que estejam fora do nosso controle razoável e não se devam a uma falta nossa;',
              'perdas causadas pelo acesso de outras pessoas à sua carteira, à sua exchange, aos seus dispositivos ou à sua conta, quando não se devam a uma falha nossa.',
            ],
          },
          'Nada do que está acima limita o seu direito de reclamar por danos causados por culpa ou dolo da Rampear, nem os direitos que a Lei argentina 24.240 de Defesa do Consumidor garante a você.',
        ],
      },
      {
        heading: 'Suspensão, encerramento da conta e mudanças nestes termos',
        body: [
          'Podemos rejeitar, pausar ou cancelar ordens, e suspender ou encerrar contas, por motivos de conformidade, de segurança ou de prevenção de fraude, ou se você não cumprir estes termos. Quando a lei permitir, vamos informar o motivo. Se uma conta for encerrada com uma ordem em andamento, nós a concluímos ou devolvemos os fundos pelo mesmo meio por onde chegaram, salvo se uma autoridade competente ordenar outra coisa.',
          'Você pode encerrar sua conta quando quiser, pedindo pelo endereço de contato no final desta página. Guardamos os dados que a lei nos obriga a manter, como explica a política de privacidade. Dentro de 10 dias corridos desde que você aceitou estes termos, também pode revogar o contrato sem custo e sem dar motivos, como explica a página do botão de arrependimento.',
          'Podemos mudar estes termos. Avisamos por email e no site antes que as mudanças entrem em vigor. Se você não concordar, pode encerrar sua conta antes dessa data; se continuar usando a Rampear depois, os novos termos se aplicam. As mudanças não afetam ordens já criadas.',
        ],
      },
      {
        heading: 'Propriedade intelectual, lei aplicável e reclamações',
        body: [
          'A marca Rampear, o site, o app, a API e seus conteúdos pertencem à Rampear ou a quem lhe concedeu licença. Você pode usá-los somente para operar com a Rampear conforme estes termos; não pode copiá-los, modificá-los nem usá-los para outro fim sem autorização.',
          'Estes termos são regidos pelas leis da República Argentina. Se você é consumidor, mantém todos os direitos da Lei 24.240 de Defesa do Consumidor e são competentes os tribunais do seu domicílio; não obrigamos você a recorrer à arbitragem. Se você usa a Rampear como empresa e a relação não é de consumo, são competentes os tribunais ordinários do domicílio legal da Rampear.',
          'Se tiver um problema, escreva para nós pelo endereço de contato no final desta página. Você também pode reclamar no sistema nacional de defesa do consumidor da Argentina, por exemplo na Ventanilla Única Federal de Defensa del Consumidor, ou na autoridade de defesa do consumidor da sua província ou município.',
        ],
      },
    ],
  },
};
