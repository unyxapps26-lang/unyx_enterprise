// Modelos prontos do construtor de formulários. O gestor aplica e ajusta depois.
// Opções de escolha não podem ter vírgula nem "|" (o construtor separa por vírgula).
import { frontStoreTemplate, selfAssessmentTemplate, type FormTemplate } from "./formQuestions"

const conformity = "Conforme|Não conforme|N/A"
const yesNo = "Sim|Não"

const openingTemplate: FormTemplate = {
  key: "front-opening",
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
]
