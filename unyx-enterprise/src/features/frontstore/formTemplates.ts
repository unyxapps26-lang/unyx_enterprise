// Modelos prontos do construtor de formulários. O gestor aplica e ajusta depois.
// Opções de escolha não podem ter vírgula nem "|" (o construtor separa por vírgula).
import type { BusinessSegment } from "@/types/domain"

import { frontStoreTemplate, selfAssessmentTemplate, type FormTemplate } from "./formQuestions"
import { restaurantTemplates } from "./restaurantTemplates"

/** Modelos pensados para a frente de caixa de loja (checkouts, carrinhos, gôndola). */
const STORE: BusinessSegment[] = ["supermarket", "retail_store"]

const conformity = "Conforme|Não conforme|N/A"
const yesNo = "Sim|Não"

const openingTemplate: FormTemplate = {
  key: "front-opening",
  segments: STORE,
  name: "Abertura da frente de caixa",
  title: "Abertura da frente de caixa",
  category: "Operacional",
  description: "Conferência de cada caixa antes de abrir para o público.",
  questions: [
    "Caixa nº ::text",
    "Operador ::employee",
    `Fundo de troco conferido ::choice=${conformity}`,
    `Bobina, sacolas e embalagens repostas ::choice=${conformity}`,
    `Maquininha, scanner, balança e gaveta funcionando ::choice=${conformity}`,
    `Posto limpo e organizado ::choice=${conformity}`,
    "Observação ::long_text?",
  ],
}

const shiftHandoverTemplate: FormTemplate = {
  key: "front-shift-handover",
  segments: STORE,
  name: "Passagem de turno",
  title: "Passagem de turno - fiscal",
  category: "Operacional",
  description: "O que o fiscal que sai precisa passar para o fiscal que entra.",
  questions: [
    "Fiscal que entrega ::employee",
    "Fiscal que recebe ::employee",
    "Horário da passagem ::time",
    "Caixas abertos ::text",
    "Pendências ::long_text",
    "Ocorrências do turno ::long_text?",
    "Recados da gerência ::long_text?",
  ],
}

const breakReliefTemplate: FormTemplate = {
  key: "front-break-relief",
  segments: STORE,
  name: "Rendição e pausas",
  title: "Rendição e pausas",
  category: "Operacional",
  description: "Controle de saída e retorno das pausas dos operadores.",
  questions: [
    "Operador ::employee",
    "Caixa ::text",
    "Tipo de pausa ::choice=Café|Almoço|Banheiro|Outro",
    "Horário de saída ::time",
    "Horário de retorno ::time",
    `Voltou no horário ::choice=${yesNo}`,
    "Quem rendeu ::employee?",
  ],
}

const cashPickupTemplate: FormTemplate = {
  key: "front-cash-pickup",
  name: "Sangria",
  title: "Sangria de caixa",
  category: "Fiscal",
  description: "Registro de cada sangria com valor e conferência.",
  questions: [
    "Operador ::employee",
    "Caixa ::text",
    "Horário ::time",
    "Valor da sangria (R$) ::text",
    "Conferido por ::employee",
    "Observação ::long_text?",
  ],
}

const cashClosingTemplate: FormTemplate = {
  key: "front-cash-closing",
  name: "Fechamento e conferência de caixa",
  title: "Fechamento e conferência de caixa",
  category: "Fiscal",
  description: "Comparação entre o valor do sistema e o valor contado no fechamento.",
  questions: [
    "Operador ::employee",
    "Caixa ::text",
    "Valor no sistema (R$) ::text",
    "Valor contado (R$) ::text",
    "Diferença ::choice=Sem diferença|Sobra|Falta",
    "Valor da diferença (R$) ::text?",
    "Motivo da diferença ::long_text?",
  ],
}

const cancellationTemplate: FormTemplate = {
  key: "front-cancellation",
  name: "Cancelamento ou estorno",
  title: "Cancelamento ou estorno",
  category: "Fiscal",
  description: "Autorização de cancelamento de item ou de cupom.",
  questions: [
    "Operador ::employee",
    "Caixa ::text",
    "Número do cupom ::text",
    "Item ou valor cancelado ::text",
    "Motivo ::choice=Erro de registro|Desistência do cliente|Preço divergente|Outro",
    "Autorizado por ::employee",
    "Detalhes ::long_text?",
  ],
}

const queueTemplate: FormTemplate = {
  key: "front-queue",
  segments: STORE,
  name: "Monitoramento de filas",
  title: "Monitoramento de filas",
  category: "Atendimento",
  description: "Ronda periódica das filas e da ação tomada.",
  questions: [
    "Horário da ronda ::time",
    "Caixas abertos ::text",
    "Maior fila ::choice=Até 3 clientes|4 a 6 clientes|Mais de 6 clientes",
    "Ação tomada ::choice=Nenhuma|Abriu caixa|Chamou reforço|Direcionou ao caixa rápido",
    "Observação ::long_text?",
  ],
}

const priceDivergenceTemplate: FormTemplate = {
  key: "front-price-divergence",
  segments: STORE,
  name: "Divergência de preço",
  title: "Divergência de preço (gôndola x caixa)",
  category: "Atendimento",
  description: "Produto com preço diferente entre a etiqueta e o sistema.",
  questions: [
    "Produto ::text",
    "Código de barras ::text?",
    "Preço na etiqueta (R$) ::text",
    "Preço no sistema (R$) ::text",
    "Ação ::choice=Cobrado o menor preço|Etiqueta corrigida|Avisado ao setor responsável",
    "Observação ::long_text?",
  ],
}

const customerIncidentTemplate: FormTemplate = {
  key: "front-customer-incident",
  name: "Ocorrência com cliente",
  title: "Ocorrência com cliente",
  category: "Atendimento",
  description: "Reclamação ou problema de cliente na frente de loja e como foi resolvido.",
  questions: [
    "Nome do cliente ::text?",
    // Tipo automático: o rótulo "Telefone" aplica a máscara (00) 00000-0000.
    "Telefone do cliente ::auto?",
    "Tipo ::choice=Preço|Atendimento|Troco|Produto|Outro",
    "Descrição da ocorrência ::long_text",
    "Resolvido ::choice=Sim|Não|Encaminhado",
    "Atendido por ::employee?",
  ],
}

const lossPreventionTemplate: FormTemplate = {
  key: "front-loss-prevention",
  segments: STORE,
  name: "Prevenção de perdas",
  title: "Prevenção de perdas",
  category: "Fiscal",
  description: "Situações de risco de perda identificadas nos caixas.",
  questions: [
    "Horário ::time",
    "Caixa ::text",
    "Situação ::choice=Mercadoria embaixo do carrinho|Item não registrado|Suspeita de furto|Embalagem violada|Outro",
    "Ação tomada ::long_text",
    "Operador envolvido ::employee?",
  ],
}

// ------------------------------------------------------------------ equipe

const attendanceTemplate: FormTemplate = {
  key: "team-attendance",
  name: "Presença do dia",
  title: "Presença do dia",
  category: "RH",
  description: "Chegada de cada colaborador comparada com a escala. Entra no resumo de pontualidade.",
  questions: [
    "Colaborador ::employee",
    "Horário previsto ::time",
    "Horário de chegada ::time?",
    "Pontualidade ::choice=No horário|Atraso|Falta|Atestado",
    "Observação ::long_text?",
  ],
}

const feedbackTemplate: FormTemplate = {
  key: "team-feedback",
  name: "Feedback ou advertência",
  title: "Feedback ou advertência",
  category: "RH",
  description: "Registro de elogio, orientação ou advertência com ciência do colaborador.",
  questions: [
    "Colaborador ::employee",
    "Tipo ::choice=Elogio|Orientação verbal|Advertência escrita",
    "Data do fato ::date",
    "Fato ocorrido ::long_text",
    `Colaborador ciente ::choice=${yesNo}`,
    "Registrado por ::employee?",
  ],
}

const trainingTemplate: FormTemplate = {
  key: "team-training",
  name: "Treinamento de novo operador",
  title: "Treinamento de novo operador",
  category: "RH",
  description: "Acompanhamento do operador em treinamento até estar apto a operar sozinho.",
  questions: [
    "Colaborador ::employee",
    "Tema ::choice=PDV|Sangria|Cancelamento|Atendimento|Outro",
    "Instrutor ::employee",
    "Desempenho ::rating",
    `Apto para operar sozinho ::choice=${yesNo}`,
    "Pontos a reforçar ::long_text?",
  ],
}

// ------------------------------------------------------------------ caixa e dinheiro

const operatorSwapTemplate: FormTemplate = {
  key: "cash-operator-swap",
  segments: STORE,
  name: "Troca de operador no caixa",
  title: "Troca de operador no caixa",
  category: "Fiscal",
  description: "Conferência da gaveta quando um operador passa o caixa para outro.",
  questions: [
    "Caixa ::text",
    "Operador que sai ::employee",
    "Operador que entra ::employee",
    "Horário da troca ::time",
    "Valor na gaveta (R$) ::text",
    `Gaveta conferida ::choice=${yesNo}`,
    "Observação ::long_text?",
  ],
}

const changeFundTemplate: FormTemplate = {
  key: "cash-change-fund",
  segments: STORE,
  name: "Recebimento de troco e moedas",
  title: "Recebimento de troco e moedas",
  category: "Fiscal",
  description: "Entrada de troco na frente de caixa e quem conferiu.",
  questions: [
    "Data do recebimento ::date",
    "Valor recebido (R$) ::text",
    "Origem ::choice=Tesouraria|Banco|Outro",
    "Conferido por ::employee",
    "Observação ::long_text?",
  ],
}

const declinedPaymentTemplate: FormTemplate = {
  key: "cash-declined-payment",
  name: "Pagamento recusado",
  title: "Pagamento recusado",
  category: "Fiscal",
  description: "Cartão, Pix ou cheque recusado no caixa e o que foi feito.",
  questions: [
    "Caixa ::text",
    "Operador ::employee",
    "Forma de pagamento ::choice=Cartão de crédito|Cartão de débito|Pix|Cheque|Outro",
    "Motivo ::choice=Sem saldo|Cartão recusado|Documento divergente|Falha na maquininha|Outro",
    "Ação tomada ::choice=Outra forma de pagamento|Compra cancelada|Autorizado pelo gerente",
    "Valor da compra (R$) ::text?",
  ],
}

// ------------------------------------------------------------------ loja e estrutura

const equipmentTemplate: FormTemplate = {
  key: "store-equipment",
  name: "Equipamento com defeito",
  title: "Equipamento com defeito",
  category: "Operacional",
  description: "Defeito em equipamento de caixa e acompanhamento do chamado.",
  questions: [
    "Caixa ::text",
    "Equipamento ::choice=Impressora|Scanner|Balança|Maquininha|Gaveta|Computador",
    "Descrição do defeito ::long_text",
    `Caixa parado ::choice=${yesNo}`,
    `Chamado aberto ::choice=${yesNo}`,
    "Número do chamado ::text?",
  ],
}

const cleaningTemplate: FormTemplate = {
  key: "store-cleaning",
  segments: STORE,
  name: "Limpeza e organização da frente",
  title: "Limpeza e organização da frente de loja",
  category: "Operacional",
  description: "Ronda de limpeza dos checkouts e da área de entrada.",
  questions: [
    "Horário da ronda ::time",
    `Checkouts limpos e organizados ::choice=${conformity}`,
    `Chão e corredores da frente ::choice=${conformity}`,
    `Lixeiras ::choice=${conformity}`,
    `Área de carrinhos e cestas ::choice=${conformity}`,
    `Expositores de checkout ::choice=${conformity}`,
    "Observação ::long_text?",
  ],
}

const cartsTemplate: FormTemplate = {
  key: "store-carts",
  segments: STORE,
  name: "Carrinhos e cestas",
  title: "Recolhimento de carrinhos e cestas",
  category: "Operacional",
  description: "Recolhimento no estacionamento e situação dos carrinhos.",
  questions: [
    "Horário ::time",
    "Responsável ::employee",
    "Carrinhos recolhidos ::text",
    "Cestas recolhidas ::text?",
    `Carrinhos danificados ::choice=${yesNo}`,
    "Observação ::long_text?",
  ],
}

const storeClosingTemplate: FormTemplate = {
  key: "store-closing",
  segments: STORE,
  name: "Fechamento da loja",
  title: "Fechamento da loja",
  category: "Operacional",
  description: "Conferência final antes de fechar a frente de loja.",
  questions: [
    "Fiscal responsável ::employee",
    "Horário de fechamento ::time",
    `Todos os caixas fechados ::choice=${yesNo}`,
    `Sangria final feita ::choice=${yesNo}`,
    `Equipamentos desligados ::choice=${yesNo}`,
    `Portas trancadas ::choice=${yesNo}`,
    `Alarme ativado ::choice=${yesNo}`,
    "Observação ::long_text?",
  ],
}

// ------------------------------------------------------------------ cliente

const returnTemplate: FormTemplate = {
  key: "customer-return",
  name: "Troca ou devolução",
  title: "Troca ou devolução no balcão",
  category: "Atendimento",
  description: "Produto trocado ou devolvido, motivo e quem autorizou.",
  questions: [
    "Produto ::text",
    "Motivo ::choice=Defeito|Vencido|Desistência|Outro",
    "Tipo ::choice=Troca|Vale-compra|Estorno",
    "Valor (R$) ::text",
    "Cupom de origem ::text?",
    "Autorizado por ::employee",
  ],
}

const satisfactionTemplate: FormTemplate = {
  key: "customer-satisfaction",
  name: "Pesquisa rápida de satisfação",
  title: "Pesquisa rápida de satisfação",
  category: "Atendimento",
  description: "Três notas e uma sugestão, para o cliente responder na saída.",
  questions: [
    "Atendimento ::rating",
    "Rapidez no caixa ::rating",
    "Limpeza da loja ::rating",
    "Indicaria a loja ::choice=Sim|Talvez|Não",
    "Sugestão ::long_text?",
  ],
}

const lostFoundTemplate: FormTemplate = {
  key: "customer-lost-found",
  name: "Achados e perdidos",
  title: "Achados e perdidos",
  category: "Atendimento",
  description: "Objeto encontrado na loja e para quem foi entregue.",
  questions: [
    "Objeto ::text",
    "Onde foi achado ::text",
    "Data ::date",
    "Horário ::time",
    "Encontrado por ::employee?",
    "Situação ::choice=Guardado|Devolvido ao dono|Descartado",
    "Entregue a ::text?",
  ],
}

export const formTemplates: FormTemplate[] = [
  frontStoreTemplate,
  selfAssessmentTemplate,
  openingTemplate,
  shiftHandoverTemplate,
  breakReliefTemplate,
  cashPickupTemplate,
  cashClosingTemplate,
  cancellationTemplate,
  queueTemplate,
  priceDivergenceTemplate,
  customerIncidentTemplate,
  lossPreventionTemplate,
  attendanceTemplate,
  feedbackTemplate,
  trainingTemplate,
  operatorSwapTemplate,
  changeFundTemplate,
  declinedPaymentTemplate,
  equipmentTemplate,
  cleaningTemplate,
  cartsTemplate,
  storeClosingTemplate,
  returnTemplate,
  satisfactionTemplate,
  lostFoundTemplate,
  ...restaurantTemplates,
]
