import { Link } from "react-router-dom"

import { LegalDocumentPage, type LegalSection } from "./LegalDocumentPage"
import { LEGAL_CONTACT_EMAIL, LEGAL_OWNER } from "./legalVersion"

const contact = (
  <a className="font-medium text-[color:var(--primary)] underline" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
    {LEGAL_CONTACT_EMAIL}
  </a>
)

const sections: LegalSection[] = [
  {
    title: "Quem oferece o serviço",
    body: (
      <p>
        O Unyx Enterprise é um programa de computador desenvolvido e oferecido por {LEGAL_OWNER}, pessoa
        física, titular do software (“Unyx”, “nós”). Contato: {contact}.
      </p>
    ),
  },
  {
    title: "Aceite destes termos",
    body: (
      <>
        <p>
          Ao criar uma conta ou usar o Unyx Enterprise, você declara que leu e aceita estes Termos de Uso e a{" "}
          <Link className="font-medium text-[color:var(--primary)] underline" to="/privacidade">
            Política de Privacidade
          </Link>
          . Se não concordar, não use o serviço.
        </p>
        <p>
          Quem cria a conta em nome de uma empresa declara ter poderes para aceitar estes termos por ela. A
          empresa cadastrada é chamada aqui de “Cliente”.
        </p>
      </>
    ),
  },
  {
    title: "O que é o serviço",
    body: (
      <>
        <p>
          O Unyx Enterprise é um sistema de gestão empresarial e operacional acessado pelo navegador (software
          como serviço). Reúne, conforme o plano contratado, módulos de operação de loja (escalas, postos,
          intervalos, alertas), frente de caixa, cadastros, gestão (financeiro, estoque, compras, comercial),
          relatórios, auditoria e recursos adicionais.
        </p>
        <p>
          Podemos incluir, alterar ou retirar funcionalidades para evoluir o serviço. Mudanças que reduzam de
          forma relevante o que o Cliente contratou serão avisadas com antecedência razoável.
        </p>
      </>
    ),
  },
  {
    title: "Conta, acesso e senhas",
    body: (
      <ul>
        <li>Os dados informados no cadastro devem ser verdadeiros e mantidos atualizados.</li>
        <li>Cada pessoa usa o próprio acesso. A senha é pessoal e não deve ser compartilhada.</li>
        <li>
          O Cliente cria e gerencia os acessos da sua equipe (usuários e fiscais), define as telas que cada um
          pode abrir e responde pelo uso feito com esses acessos.
        </li>
        <li>Suspeita de uso indevido de uma conta deve ser comunicada imediatamente pelo contato acima.</li>
      </ul>
    ),
  },
  {
    title: "Teste grátis, planos e pagamento",
    body: (
      <ul>
        <li>
          Cada empresa tem direito a um único período de teste grátis de 14 dias, com todos os módulos. O
          direito ao teste é verificado pela conta, pelo e-mail e pelo CPF ou CNPJ do responsável.
        </li>
        <li>
          Ao fim do teste ou de um período pago sem renovação, o Cliente tem um prazo para pagar e recebe um
          aviso final. Depois disso, a conta passa a funcionar apenas para consulta, até o pagamento.
        </li>
        <li>
          Empresas que nunca fizeram um pagamento têm a conta e os dados excluídos 14 dias após o fim do teste
          grátis.
        </li>
        <li>
          Os valores, módulos e limites de cada plano são os mostrados na tela “Plano e cobrança” no momento da
          contratação. O pagamento é feito por PIX, com envio do comprovante pelo sistema.
        </li>
      </ul>
    ),
  },
  {
    title: "Uso permitido e proibido",
    body: (
      <>
        <p>O serviço deve ser usado apenas para a gestão do negócio do Cliente, de acordo com a lei. É proibido:</p>
        <ul>
          <li>acessar dados de outras empresas ou tentar contornar os controles de acesso;</li>
          <li>copiar, modificar, revender ou fazer engenharia reversa do software;</li>
          <li>sobrecarregar, atacar ou testar a segurança do sistema sem autorização por escrito;</li>
          <li>inserir conteúdo ilícito ou dados pessoais sem base legal para tratá-los;</li>
          <li>usar o serviço para enviar comunicações não solicitadas.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Dados inseridos pelo Cliente",
    body: (
      <>
        <p>
          Os dados que o Cliente insere no sistema (colaboradores, escalas, clientes, produtos, vendas, finanças
          e demais registros) pertencem ao Cliente. Nós os tratamos apenas para prestar o serviço.
        </p>
        <p>
          Para os dados pessoais de colaboradores e clientes do Cliente, o Cliente é o controlador e nós somos o
          operador, nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018). Cabe ao Cliente ter base
          legal para coletar esses dados e informar os titulares. Os detalhes estão na Política de Privacidade.
        </p>
      </>
    ),
  },
  {
    title: "Propriedade intelectual",
    body: (
      <p>
        O software, o código, as telas, os textos e as marcas Unyx, Unyx Enterprise e UNYX DIGITAL pertencem ao
        titular indicado no item 1 e são protegidos pelas Leis nº 9.609/1998 e nº 9.610/1998. O Cliente recebe
        apenas o direito de usar o serviço, de forma limitada, não exclusiva e intransferível, enquanto a conta
        estiver ativa. Nenhum direito sobre o código-fonte é concedido.
      </p>
    ),
  },
  {
    title: "Recursos de inteligência artificial",
    body: (
      <p>
        O assistente de IA gera análises e sugestões de forma automática e pode cometer erros. As respostas são
        apoio à decisão: a decisão final e a conferência são sempre do usuário. Ao usar o assistente, as
        informações da pergunta e o contexto operacional necessário são enviados ao provedor de IA para gerar
        a resposta, como descrito na Política de Privacidade.
      </p>
    ),
  },
  {
    title: "Obrigações fiscais e trabalhistas",
    body: (
      <p>
        O Unyx Enterprise é uma ferramenta de apoio à gestão. O módulo de cupons e NFC-e funciona em modo local e
        não transmite documentos à SEFAZ: os documentos gerados nele não têm validade fiscal. O cumprimento das
        obrigações fiscais, trabalhistas (escalas, jornadas, intervalos) e contábeis continua sendo
        responsabilidade do Cliente.
      </p>
    ),
  },
  {
    title: "Disponibilidade e suporte",
    body: (
      <p>
        Trabalhamos para manter o serviço disponível e seguro, mas ele pode ter interrupções para manutenção,
        por falhas de provedores de infraestrutura ou de internet. Não garantimos funcionamento ininterrupto ou
        livre de erros. O suporte é prestado pelo contato do item 1.
      </p>
    ),
  },
  {
    title: "Limitação de responsabilidade",
    body: (
      <p>
        Na máxima extensão permitida pela lei, não respondemos por lucros cessantes, perda de receita ou danos
        indiretos decorrentes do uso ou da indisponibilidade do serviço, nem por decisões tomadas com base nas
        informações do sistema. Nossa responsabilidade total fica limitada ao valor pago pelo Cliente nos 12
        meses anteriores ao fato. Esta limitação não se aplica aos casos em que a lei a proíbe.
      </p>
    ),
  },
  {
    title: "Suspensão e encerramento",
    body: (
      <ul>
        <li>O Cliente pode encerrar a conta a qualquer momento pelo contato do item 1.</li>
        <li>
          Podemos suspender ou encerrar contas que violem estes termos, coloquem o sistema em risco ou fiquem
          sem pagamento, conforme o item 5.
        </li>
        <li>
          Antes da exclusão de uma conta paga, o Cliente pode pedir a exportação dos seus dados pelo contato do
          item 1.
        </li>
      </ul>
    ),
  },
  {
    title: "Alterações destes termos",
    body: (
      <p>
        Estes termos podem ser atualizados. Cada versão tem data. Quando houver mudança relevante, o sistema
        pedirá um novo aceite no próximo acesso; sem o aceite, o uso do serviço fica bloqueado.
      </p>
    ),
  },
  {
    title: "Lei aplicável e foro",
    body: (
      <p>
        Estes termos são regidos pelas leis brasileiras. Fica eleito o foro do domicílio do titular indicado no
        item 1, ressalvado o direito do consumidor, quando houver relação de consumo, de propor ação no seu
        próprio domicílio.
      </p>
    ),
  },
]

export function TermsPage() {
  return (
    <LegalDocumentPage
      title="Termos de Uso"
      intro={
        <p>
          Estes termos regulam o uso do Unyx Enterprise. Leia com atenção: eles explicam o que o serviço oferece,
          as regras de uso, o teste grátis e a cobrança, e os limites de responsabilidade.
        </p>
      }
      sections={sections}
    />
  )
}
