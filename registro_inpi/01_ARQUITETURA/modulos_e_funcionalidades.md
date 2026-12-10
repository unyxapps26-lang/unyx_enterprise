# Módulos e funcionalidades

Fonte: menu do sistema (`unyx-enterprise/src/app/layout/navConfig.ts`) e rotas (`AppRouter.tsx`).

## Operação

| Módulo | Rota | Finalidade |
|---|---|---|
| Início | `/app` | Atalhos e resumo do dia |
| Dashboard | `/app/dashboard` | Situação da operação ao vivo: quem está trabalhando, em intervalo, atrasado |
| Mapa de postos | `/app/allocation` | Alocação de colaboradores em caixas e postos, por setor |
| Sala de intervalo | `/app/break-room` | Controle de intervalos, inclusive de quem está sem posto |
| Alertas | `/app/alerts` | Atrasos, faltas, intervalos estourados e ocorrências |
| Escalas | `/app/schedules` | Escala de trabalho e conciliação com a presença real |
| Checklists | `/app/checklists` | Checklists e procedimentos da loja |
| Anotações | `/app/notes` | Registro de ocorrências da frente de loja |
| Formulários | `/app/forms` | Formulários de controle e avaliação |

## Cadastros

| Módulo | Rota | Finalidade |
|---|---|---|
| Filiais e setores | `/app/branches` | Estrutura da empresa |
| Colaboradores | `/app/employees` | Cadastro da equipe |
| Clientes | `/app/customers` | Cadastro de clientes, com dados comerciais |
| Usuários | `/app/users` | Acessos ao sistema e convites |
| Fiscais | `/app/staff` | Acesso de fiscais por código da loja, código e senha |
| Configurações | `/app/settings` | Regras operacionais (tolerâncias, picos, intervalos) |
| Plano e cobrança | `/app/billing` | Plano contratado e pagamento (PIX) |

## Vendas (PDV)

| Módulo | Rota | Finalidade |
|---|---|---|
| PDV — Venda | `/app/pos/sell` | Frente de caixa |
| Caixa | `/app/pos/cash` | Abertura, sangria, suprimento e fechamento |
| Produtos | `/app/pos/products` | Produtos, variantes, embalagens, preços |
| Troca de moedas | `/app/pos/coins` | Controle de troco e moedas |
| Descontos | `/app/pos/discounts` | Descontos no caixa |
| Encomendas | `/app/pos/orders` | Pedidos de clientes |
| Produção | `/app/pos/production` | Ordens de produção |
| Cartazes | `/app/pos/posters` | Editor de cartazes de preço com geração de PDF |
| Histórico | `/app/pos/sales` | Vendas realizadas |
| Cupons / NFC-e | `/app/pos/fiscal` | Documentos fiscais |
| Entregas | `/app/deliveries` | Entregas e retiradas |

## Gestão

| Módulo | Rota | Finalidade |
|---|---|---|
| Financeiro | `/app/finance` | Contas a pagar e a receber, contas bancárias |
| Estoque | `/app/stock` | Depósitos, lotes e movimentações |
| Compras | `/app/purchases` | Solicitações, cotações e pedidos de compra |
| Comercial | `/app/commercial` | Orçamentos, tabelas de preço, metas e comissões |

## Relatórios e recursos adicionais

| Módulo | Rota | Finalidade |
|---|---|---|
| Relatórios | `/app/reports` | Faltas, atrasos, recorrência, vendas |
| Auditoria | `/app/audit` | Histórico de ações com autor e horário |
| Comms | `/app/comms` | Comunicados internos |
| Game | `/app/game` | Gamificação da equipe |
| Academy | `/app/academy` | Treinamentos |
| AI | `/app/ai` | Assistente de IA para a operação |
| Meu perfil | `/app/profile` | Dados do usuário |
| Admin da plataforma | `/app/platform` | Administração de contas, planos e testes (só administradores da plataforma) |

## Modos de operação

A empresa escolhe o tipo de negócio no cadastro e o sistema ajusta regras, setores e postos
sugeridos: Supermercado, Atacado/Varejo, Restaurante, Farmácia e Outro
(`src/features/ops/modes/operationalModes.ts`, `src/lib/segmentConfig.ts`).
