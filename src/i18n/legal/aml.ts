import type { LegalTranslations } from '@/i18n/legal/types';

export const doc: LegalTranslations = {
  es: {
    title: 'Prevención de lavado de activos y financiamiento del terrorismo, y verificación de identidad',
    summary: 'Cómo Rampear previene el lavado de activos y el financiamiento del terrorismo, y por qué verificamos la identidad de cada cliente antes de su primera orden.',
    sections: [
      {
        heading: 'Nuestro compromiso',
        body: [
          'Rampear aplica las normas de prevención del lavado de activos y del financiamiento del terrorismo aplicables a los proveedores de servicios de activos virtuales en Argentina: la Ley 25.246 y sus modificatorias, y las resoluciones de la Unidad de Información Financiera (UIF) para ese tipo de proveedores.',
          'Esta política resume cómo lo hacemos. No describe todos nuestros procedimientos internos, que no publicamos para que no puedan usarse para eludir los controles.',
        ],
      },
      {
        heading: 'Verificación de identidad',
        body: [
          'Cada cliente verifica su identidad antes de su primera orden:',
          {
            list: [
              'Personas: nombre completo, DNI, CUIT o CUIL, fecha de nacimiento y una validación de documento y selfie con un proveedor de verificación de identidad.',
              'Empresas: razón social, CUIT de la empresa y los datos y el documento de quien la representa.',
            ],
          },
          'Según el perfil y la actividad de cada cliente, podemos pedir información o documentación adicional, por ejemplo sobre el origen de los fondos, la actividad, los beneficiarios finales de una empresa o si sos una persona expuesta políticamente. Mantené tus datos actualizados y avisanos si cambian.',
        ],
      },
      {
        heading: 'Cuentas propias y pagos de terceros',
        body: [
          'Solo se opera con cuentas propias. Los pesos tienen que salir de una cuenta bancaria o virtual a tu nombre, o a nombre de la empresa, y los pesos que pagamos van a un CBU, CVU o alias con el mismo CUIT. Antes de confirmar una orden de salida te mostramos el titular de la cuenta.',
          'Un pago que llega desde una cuenta con otro CUIT no se procesa automáticamente: queda en revisión y, si no corresponde completar la orden, se devuelve a la cuenta de origen.',
          'Las empresas que usan la API solo pueden recibir cripto en direcciones que autorizaron antes en su cuenta.',
        ],
      },
      {
        heading: 'Revisión manual y análisis de operaciones',
        body: [
          'Un operador revisa los casos que lo requieren, por ejemplo cuando los datos de identidad no coinciden, o cuando un pago llega desde una cuenta de otro CUIT, por un monto distinto o fuera de plazo.',
          'Analizamos las operaciones para detectar las que sean inusuales o no se correspondan con el perfil del cliente. Las acciones de los operadores quedan en un registro de auditoría.',
        ],
      },
      {
        heading: 'Usos prohibidos',
        body: [
          {
            list: [
              'operar con fondos de terceros o por cuenta de otra persona;',
              'usar cuentas bancarias, virtuales o de destino que no sean tuyas;',
              'fraude, estafas o cualquier otra actividad ilegal;',
              'operar si sos, o actuás en nombre de, una persona o entidad incluida en listas de sanciones aplicables, como las del Consejo de Seguridad de las Naciones Unidas o el Registro Público de Personas y Entidades vinculadas a actos de Terrorismo y su Financiamiento (RePET);',
              'dividir operaciones para evitar los límites o los controles.',
            ],
          },
        ],
      },
      {
        heading: 'Qué medidas podemos tomar',
        body: [
          {
            list: [
              'pedirte información o documentación adicional;',
              'no abrir una cuenta o rechazar una orden;',
              'pausar una orden mientras la revisamos;',
              'cancelar órdenes y suspender o cerrar cuentas;',
              'informar operaciones a la UIF o a otras autoridades cuando la ley lo exige.',
            ],
          },
          'La ley puede impedirnos contarte que informamos una operación o explicarte el motivo de una medida.',
        ],
      },
      {
        heading: 'Conservación de registros y consultas',
        body: [
          'Conservamos los datos de identidad y los registros de órdenes y pagos durante el plazo que exigen las normas de prevención de lavado de activos, también después de que cierres tu cuenta. Por eso no podemos borrarlos antes, aunque nos lo pidas. Los tratamos según nuestra política de privacidad.',
          'Si tenés dudas sobre esta política, escribinos a través de la dirección de contacto que figura al final de esta página.',
        ],
      },
    ],
  },
  en: {
    title: 'AML and KYC policy',
    summary: 'How Rampear prevents money laundering and terrorist financing, and why we verify the identity of every customer before their first order.',
    sections: [
      {
        heading: 'Our commitment',
        body: [
          'Rampear applies the anti-money-laundering and counter-terrorist-financing rules that apply to virtual asset service providers in Argentina: Law 25.246 and its amendments, and the resolutions of the Financial Information Unit (Unidad de Información Financiera, UIF) for that type of provider.',
          'This policy summarizes how we do it. It does not describe all our internal procedures, which we do not publish so they cannot be used to get around the controls.',
        ],
      },
      {
        heading: 'Identity verification',
        body: [
          'Every customer verifies their identity before their first order:',
          {
            list: [
              'Persons: full name, DNI (Argentine ID), CUIT or CUIL (tax ID), date of birth and a document and selfie check with an identity verification provider.',
              'Businesses: legal name, the company’s CUIT and the details and ID document of its representative.',
            ],
          },
          'Depending on each customer’s profile and activity, we may ask for more information or documents, for example about the source of funds, the activity, a company’s beneficial owners or whether you are a politically exposed person. Keep your details up to date and tell us if they change.',
        ],
      },
      {
        heading: 'Own accounts and third-party payments',
        body: [
          'Only your own accounts can be used. Pesos must come from a bank or virtual account in your name, or in the business’s name, and the pesos we pay go to a CBU, CVU or alias with the same CUIT. Before you confirm an off-ramp order, we show you the account holder.',
          'A payment that arrives from an account with another CUIT is not processed automatically: it is held for review and, if the order should not be completed, it is refunded to the origin account.',
          'Businesses that use the API can receive crypto only at addresses they authorized beforehand in their account.',
        ],
      },
      {
        heading: 'Manual review and transaction analysis',
        body: [
          'An operator reviews the cases that need it, for example when identity details do not match, or when a payment arrives from an account with another CUIT, for a different amount or after the time limit.',
          'We analyze transactions to detect those that are unusual or do not match the customer’s profile. Operator actions are recorded in an audit log.',
        ],
      },
      {
        heading: 'Prohibited uses',
        body: [
          {
            list: [
              'trading with third-party funds or on behalf of another person;',
              'using bank, virtual or destination accounts that are not yours;',
              'fraud, scams or any other illegal activity;',
              'trading if you are, or act on behalf of, a person or entity on applicable sanctions lists, such as those of the United Nations Security Council or Argentina’s public registry of persons and entities linked to terrorism and its financing (RePET);',
              'splitting transactions to avoid limits or controls.',
            ],
          },
        ],
      },
      {
        heading: 'What measures we can take',
        body: [
          {
            list: [
              'ask you for more information or documents;',
              'decline to open an account or reject an order;',
              'pause an order while we review it;',
              'cancel orders and suspend or close accounts;',
              'report transactions to the UIF or other authorities when the law requires it.',
            ],
          },
          'The law may prevent us from telling you that we reported a transaction or from explaining the reason for a measure.',
        ],
      },
      {
        heading: 'Record keeping and questions',
        body: [
          'We keep identity data and order and payment records for the period the anti-money-laundering rules require, also after you close your account. That is why we cannot delete them earlier, even if you ask. We process them under our privacy policy.',
          'If you have questions about this policy, write to us through the contact address at the end of this page.',
        ],
      },
    ],
  },
  pt: {
    title: 'Política de PLD e KYC',
    summary: 'Como a Rampear previne a lavagem de dinheiro e o financiamento do terrorismo, e por que verificamos a identidade de cada cliente antes da sua primeira ordem.',
    sections: [
      {
        heading: 'Nosso compromisso',
        body: [
          'A Rampear aplica as normas de prevenção à lavagem de dinheiro e ao financiamento do terrorismo aplicáveis aos provedores de serviços de ativos virtuais na Argentina: a Lei 25.246 e suas alterações, e as resoluções da Unidade de Informação Financeira (Unidad de Información Financiera, UIF) para esse tipo de provedor.',
          'Esta política resume como fazemos isso. Ela não descreve todos os nossos procedimentos internos, que não publicamos para que não possam ser usados para contornar os controles.',
        ],
      },
      {
        heading: 'Verificação de identidade',
        body: [
          'Cada cliente verifica sua identidade antes da sua primeira ordem:',
          {
            list: [
              'Pessoas: nome completo, DNI (documento argentino), CUIT ou CUIL (identificação fiscal), data de nascimento e uma validação de documento e selfie com um provedor de verificação de identidade.',
              'Empresas: razão social, CUIT da empresa e os dados e o documento de quem a representa.',
            ],
          },
          'Conforme o perfil e a atividade de cada cliente, podemos pedir informações ou documentos adicionais, por exemplo sobre a origem dos fundos, a atividade, os beneficiários finais de uma empresa ou se você é uma pessoa politicamente exposta. Mantenha seus dados atualizados e avise-nos se mudarem.',
        ],
      },
      {
        heading: 'Contas próprias e pagamentos de terceiros',
        body: [
          'Só se opera com contas próprias. Os pesos precisam sair de uma conta bancária ou virtual no seu nome, ou no nome da empresa, e os pesos que pagamos vão para um CBU, CVU ou alias com o mesmo CUIT. Antes de você confirmar uma ordem de saída, mostramos o titular da conta.',
          'Um pagamento que chega de uma conta com outro CUIT não é processado automaticamente: fica em revisão e, se não for o caso de concluir a ordem, é devolvido para a conta de origem.',
          'As empresas que usam a API só podem receber cripto em endereços que autorizaram antes na sua conta.',
        ],
      },
      {
        heading: 'Revisão manual e análise de operações',
        body: [
          'Um operador revisa os casos que exigem isso, por exemplo quando os dados de identidade não coincidem, ou quando um pagamento chega de uma conta com outro CUIT, com um valor diferente ou fora do prazo.',
          'Analisamos as operações para detectar as que sejam incomuns ou não correspondam ao perfil do cliente. As ações dos operadores ficam em um registro de auditoria.',
        ],
      },
      {
        heading: 'Usos proibidos',
        body: [
          {
            list: [
              'operar com fundos de terceiros ou por conta de outra pessoa;',
              'usar contas bancárias, virtuais ou de destino que não sejam suas;',
              'fraude, golpes ou qualquer outra atividade ilegal;',
              'operar se você for, ou agir em nome de, uma pessoa ou entidade incluída em listas de sanções aplicáveis, como as do Conselho de Segurança das Nações Unidas ou o registro público argentino de pessoas e entidades vinculadas a atos de terrorismo e ao seu financiamento (RePET);',
              'dividir operações para evitar os limites ou os controles.',
            ],
          },
        ],
      },
      {
        heading: 'Quais medidas podemos tomar',
        body: [
          {
            list: [
              'pedir informações ou documentos adicionais;',
              'não abrir uma conta ou rejeitar uma ordem;',
              'pausar uma ordem enquanto a revisamos;',
              'cancelar ordens e suspender ou encerrar contas;',
              'informar operações à UIF ou a outras autoridades quando a lei exige.',
            ],
          },
          'A lei pode nos impedir de contar que informamos uma operação ou de explicar o motivo de uma medida.',
        ],
      },
      {
        heading: 'Guarda de registros e dúvidas',
        body: [
          'Guardamos os dados de identidade e os registros de ordens e pagamentos pelo prazo que as normas de prevenção à lavagem de dinheiro exigem, inclusive depois que você encerrar sua conta. Por isso não podemos apagá-los antes, mesmo que você peça. Nós os tratamos conforme a nossa política de privacidade.',
          'Se tiver dúvidas sobre esta política, escreva para nós pelo endereço de contato no final desta página.',
        ],
      },
    ],
  },
};
