// Modelos prontos para restaurantes: cozinha, salão e segurança dos alimentos (plano IMO, seção 6).
// Opções de escolha não podem ter vírgula nem "|" (o construtor separa por vírgula).
import type { FormTemplate } from "./formQuestions"

const conformity = "Conforme|Não conforme|N/A"
const yesNo = "Sim|Não"
const RESTAURANT: FormTemplate["segments"] = ["restaurant"]

const kitchenOpening: FormTemplate = {
  key: "rest-kitchen-opening",
  segments: RESTAURANT,
  name: "Abertura da cozinha",
  title: "Abertura da cozinha",
  category: "Operacional",
  description: "Conferência antes de começar o preparo: equipamentos, higiene, insumos e equipe.",
  questions: [
    "Responsável ::employee",
    "Horário ::time",
    `Bancadas e utensílios higienizados ::choice=${conformity}`,
    `Equipamentos ligados e funcionando ::choice=${conformity}`,
    `Câmaras e geladeiras na temperatura ::choice=${conformity}`,
    `Equipe com uniforme touca e sem adornos ::choice=${conformity}`,
    `Insumos do dia separados e identificados ::choice=${conformity}`,
    `Lixeiras limpas com tampa e pedal ::choice=${conformity}`,
    "Observação ::long_text?",
  ],
}

const kitchenClosing: FormTemplate = {
  key: "rest-kitchen-closing",
  segments: RESTAURANT,
  name: "Fechamento da cozinha",
  title: "Fechamento da cozinha",
  category: "Operacional",
  description: "Limpeza, guarda de sobras etiquetadas, equipamentos desligados e pendências para o dia seguinte.",
  questions: [
    "Responsável ::employee",
    "Horário ::time",
    `Sobras resfriadas etiquetadas e guardadas ::choice=${conformity}`,
    `Alimentos impróprios descartados e registrados ::choice=${conformity}`,
    `Piso bancadas e coifa limpos ::choice=${conformity}`,
    `Gás e equipamentos desligados ::choice=${conformity}`,
    `Câmaras fechadas e na temperatura ::choice=${conformity}`,
    "Pendências para a abertura ::long_text?",
  ],
}

const temperatureLog: FormTemplate = {
  key: "rest-temperature-log",
  segments: RESTAURANT,
  name: "Registro de temperatura",
  title: "Registro de temperatura de equipamentos",
  category: "Operacional",
  description: "Leitura de geladeiras, freezers, câmaras e balcões térmicos, com a ação quando sai da faixa.",
  questions: [
    "Equipamento ::choice=Geladeira|Freezer|Câmara fria|Balcão quente|Balcão refrigerado|Outro",
    "Identificação do equipamento ::text",
    "Horário da leitura ::time",
    "Temperatura lida (°C) ::text",
    `Dentro da faixa definida ::choice=${yesNo}`,
    "Ação tomada se fora da faixa ::long_text?",
    "Responsável ::employee",
  ],
}

const receivingCheck: FormTemplate = {
  key: "rest-receiving",
  segments: RESTAURANT,
  name: "Recebimento de mercadorias",
  title: "Recebimento de mercadorias e insumos",
  category: "Operacional",
  description: "Conferência de cada entrega: temperatura, embalagem, validade e quantidade.",
  questions: [
    "Fornecedor ::text",
    "Data ::date",
    "Nota fiscal ::text?",
    "Temperatura dos refrigerados/congelados (°C) ::text?",
    `Embalagens íntegras e limpas ::choice=${conformity}`,
    `Validade e rotulagem conferidas ::choice=${conformity}`,
    `Quantidade confere com o pedido ::choice=${conformity}`,
    "Situação ::choice=Recebido|Recebido com ressalva|Devolvido",
    "Motivo da ressalva ou devolução ::long_text?",
    "Conferente ::employee",
  ],
}

const cleaningLog: FormTemplate = {
  key: "rest-cleaning-log",
  segments: RESTAURANT,
  name: "Higienização programada",
  title: "Registro de limpeza e higienização",
  category: "Operacional",
  description: "Área, produto usado e quem limpou, para manter o histórico exigido pela vigilância.",
  questions: [
    "Área ::choice=Cozinha|Salão|Banheiros|Estoque|Câmara fria|Área de lixo|Outra",
    "Tipo ::choice=Diária|Semanal|Mensal|Pontual",
    "Produto utilizado ::text?",
    `Feita conforme o procedimento ::choice=${conformity}`,
    "Responsável ::employee",
    "Observação ::long_text?",
  ],
}

const wasteLog: FormTemplate = {
  key: "rest-waste-log",
  segments: RESTAURANT,
  name: "Desperdício e descarte",
  title: "Registro de desperdício e descarte",
  category: "Operacional",
  description: "O que foi jogado fora, quanto e por quê. Base para reduzir perdas e o CMV.",
  questions: [
    "Item ou preparação ::text",
    "Quantidade ::text",
    "Motivo ::choice=Vencido|Sobra do dia|Erro de preparo|Devolução do cliente|Queda ou acidente|Armazenamento inadequado|Outro",
    "Setor ::choice=Cozinha|Salão|Bar|Estoque|Delivery",
    "Responsável ::employee",
    "Como evitar da próxima vez ::long_text?",
  ],
}

const pestControl: FormTemplate = {
  key: "rest-pest-control",
  segments: RESTAURANT,
  name: "Controle de pragas",
  title: "Controle de pragas",
  category: "Operacional",
  description: "Visita da empresa de controle ou sinal de praga encontrado, com o que foi feito.",
  questions: [
    "Tipo ::choice=Visita programada|Ocorrência encontrada",
    "Data ::date",
    "Empresa responsável ::text?",
    "Área ::text",
    "Descrição ::long_text",
    `Certificado ou laudo arquivado ::choice=${yesNo}`,
    "Responsável ::employee",
  ],
}

const orderDelay: FormTemplate = {
  key: "rest-order-delay",
  segments: RESTAURANT,
  name: "Pedido atrasado ou devolvido",
  title: "Pedido atrasado ou devolvido",
  category: "Atendimento",
  description: "Pedido que passou do tempo ou voltou para a cozinha, causa e como o cliente foi atendido.",
  questions: [
    "Mesa ou nº do pedido ::text",
    "Canal ::choice=Salão|Balcão|Retirada|Delivery",
    "Horário do pedido ::time",
    "Horário da entrega ::time?",
    "Ocorrência ::choice=Atraso|Prato errado|Ponto errado|Item faltando|Qualidade|Outro",
    "Causa ::long_text?",
    "Solução para o cliente ::choice=Refeito|Cortesia|Desconto|Cancelado|Sem ação",
    "Responsável ::employee",
  ],
}

const foodHandlerHygiene: FormTemplate = {
  key: "rest-handler-hygiene",
  segments: RESTAURANT,
  name: "Higiene dos manipuladores",
  title: "Higiene pessoal dos manipuladores",
  category: "RH",
  description: "Verificação diária de uniforme, unhas, adornos, saúde e lavagem das mãos.",
  questions: [
    "Colaborador ::employee",
    `Uniforme limpo e completo ::choice=${conformity}`,
    `Cabelo protegido e sem barba aparente ::choice=${conformity}`,
    `Unhas curtas sem esmalte e sem adornos ::choice=${conformity}`,
    `Sem sintomas de doença ou ferimentos expostos ::choice=${conformity}`,
    `Lava as mãos nos momentos certos ::choice=${conformity}`,
    "Orientação dada ::long_text?",
  ],
}

const dishTastingCheck: FormTemplate = {
  key: "rest-dish-standard",
  segments: RESTAURANT,
  name: "Padrão do prato",
  title: "Conferência do padrão do prato",
  category: "Operacional",
  description: "Confere se o prato saiu igual à ficha técnica: porção, montagem, temperatura e sabor.",
  questions: [
    "Prato ::text",
    "Cozinheiro ::employee",
    `Porção conforme a ficha técnica ::choice=${conformity}`,
    `Montagem conforme o padrão ::choice=${conformity}`,
    `Temperatura de servir adequada ::choice=${conformity}`,
    "Sabor ::rating",
    "Ajuste necessário ::long_text?",
  ],
}

export const restaurantTemplates: FormTemplate[] = [
  kitchenOpening,
  kitchenClosing,
  temperatureLog,
  receivingCheck,
  cleaningLog,
  wasteLog,
  pestControl,
  orderDelay,
  foodHandlerHygiene,
  dishTastingCheck,
]
