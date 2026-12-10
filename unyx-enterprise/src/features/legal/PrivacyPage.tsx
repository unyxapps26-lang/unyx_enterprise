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
    title: "Quem é o responsável",
    body: (
      <p>
        O responsável pelo tratamento dos dados descritos nesta política é {LEGAL_OWNER}, pessoa física, titular
        do Unyx Enterprise. O encarregado pelo tratamento de dados pessoais (art. 41 da LGPD) é o próprio
        titular, pelo e-mail {contact}.
      </p>
    ),
  },
  {
    title: "Controlador e operador",
    body: (
      <>
        <p>
          <strong>Somos controladores</strong> dos dados das contas de acesso (quem entra no sistema) e dos dados
          de cadastro e cobrança das empresas clientes.
        </p>
        <p>
          <strong>Somos operadores</strong> dos dados pessoais que a empresa cliente insere no sistema sobre os
          seus colaboradores e os seus clientes. Nesse caso, a empresa cliente é a controladora: ela decide o que
          registrar e responde pela base legal. Pedidos sobre esses dados devem ser feitos primeiro à empresa; nós
          ajudamos a empresa a atendê-los.
        </p>
      </>
    ),
  },
  {
    title: "Quais dados tratamos",
    body: (
      <ul>
        <li>
          <strong>Conta de acesso:</strong> nome, e-mail, código de acesso (fiscais), função e filial. A senha é
          guardada pelo serviço de autenticação apenas de forma criptografada (hash); ninguém consegue lê-la.
        </li>
        <li>
          <strong>Empresa cliente:</strong> razão social, nome fantasia, CPF ou CNPJ, endereço, cidade e estado,
          segmento e plano contratado.
        </li>
        <li>
          <strong>Cobrança:</strong> pedidos de pagamento, valores, situação e comprovantes de PIX enviados.
        </li>
        <li>
          <strong>Registros de uso:</strong> ações feitas no sistema, com usuário, data e hora (auditoria), e
          registros técnicos de acesso mantidos pelos provedores de infraestrutura, como endereço IP.
        </li>
        <li>
          <strong>Inseridos pela empresa cliente:</strong> dados de colaboradores (nome, telefone, documento,
          função, escalas, presença, atrasos e intervalos) e de clientes finais (nome, CPF ou CNPJ, telefone,
          e-mail, data de nascimento, endereço, preferência de receber ofertas), além de vendas, pagamentos e
          demais registros da operação.
        </li>
        <li>
          <strong>No seu navegador:</strong> preferências (tema, favoritos), rascunhos e o código da loja usado
          na entrada do fiscal ficam guardados localmente no navegador. Não usamos cookies de publicidade nem
          ferramentas de rastreamento de terceiros.
        </li>
      </ul>
    ),
  },
  {
    title: "Para que usamos e com qual base legal",
    body: (
      <ul>
        <li>
          Criar e manter a conta, prestar o serviço, dar suporte e cobrar: execução de contrato (art. 7º, V, da
          LGPD).
        </li>
        <li>
          Garantir a segurança, registrar a auditoria de ações e evitar fraudes, inclusive o uso repetido do teste
          grátis: legítimo interesse (art. 7º, IX) e exercício regular de direitos (art. 7º, VI).
        </li>
        <li>Cumprir obrigações legais e atender autoridades: obrigação legal (art. 7º, II).</li>
        <li>
          Tratar os dados inseridos pela empresa cliente: conforme as instruções dela, que é a controladora e
          define a base legal.
        </li>
      </ul>
    ),
  },
  {
    title: "Com quem compartilhamos",
    body: (
      <>
        <p>Não vendemos dados. Compartilhamos apenas com os fornecedores necessários para o serviço funcionar:</p>
        <ul>
          <li>
            <strong>Supabase:</strong> banco de dados, autenticação e armazenamento de arquivos.
          </li>
          <li>
            <strong>GitHub (GitHub Pages):</strong> hospedagem das páginas do aplicativo; recebe dados técnicos de
            acesso, como endereço IP.
          </li>
          <li>
            <strong>OpenAI:</strong> somente quando o assistente de IA é usado; recebe a pergunta e o contexto
            operacional necessário para responder.
          </li>
          <li>
            <strong>ViaCEP:</strong> recebe o CEP digitado para preencher o endereço.
          </li>
        </ul>
        <p>Também podemos compartilhar dados quando exigido por lei ou por ordem de autoridade competente.</p>
      </>
    ),
  },
  {
    title: "Transferência internacional",
    body: (
      <p>
        Alguns desses fornecedores guardam ou processam dados em servidores fora do Brasil, como nos Estados
        Unidos. Essas transferências ocorrem para executar o contrato e com fornecedores que adotam garantias
        contratuais e de segurança compatíveis com a LGPD (art. 33).
      </p>
    ),
  },
  {
    title: "Por quanto tempo guardamos",
    body: (
      <ul>
        <li>Enquanto a conta da empresa estiver ativa.</li>
        <li>
          Empresas que nunca fizeram pagamento: conta e dados excluídos 14 dias após o fim do teste grátis.
          Guardamos apenas o registro de que o teste foi usado (conta, e-mail e CPF ou CNPJ), para impedir novo
          teste.
        </li>
        <li>
          Empresas que deixam de pagar: os dados ficam disponíveis apenas para consulta e não são apagados
          automaticamente; a exclusão pode ser pedida pelo contato do item 1.
        </li>
        <li>Dados que a lei manda guardar ficam pelo prazo legal, mesmo após o encerramento da conta.</li>
      </ul>
    ),
  },
  {
    title: "Como protegemos",
    body: (
      <ul>
        <li>Conexão sempre criptografada (HTTPS).</li>
        <li>
          Separação dos dados por empresa e por filial diretamente no banco de dados: um usuário só acessa os
          registros que o seu perfil permite.
        </li>
        <li>Senhas guardadas apenas como hash; chaves de serviços externos guardadas fora do código.</li>
        <li>Registro de auditoria das ações feitas no sistema.</li>
      </ul>
    ),
  },
  {
    title: "Seus direitos",
    body: (
      <>
        <p>
          Pela LGPD (art. 18), você pode pedir: confirmação de que tratamos seus dados, acesso, correção,
          anonimização, bloqueio ou eliminação de dados desnecessários, portabilidade, informação sobre
          compartilhamento, e revogação do consentimento quando ele for a base legal.
        </p>
        <p>
          Para dados da sua conta de acesso, escreva para {contact}. Se você é colaborador ou cliente de uma
          empresa que usa o Unyx Enterprise, faça o pedido à própria empresa, que é a controladora.
        </p>
        <p>
          Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
        </p>
      </>
    ),
  },
  {
    title: "Menores de idade",
    body: (
      <p>
        O serviço é destinado a empresas e a maiores de 18 anos. Não coletamos intencionalmente dados de crianças
        para criar contas.
      </p>
    ),
  },
  {
    title: "Alterações desta política",
    body: (
      <p>
        Esta política pode ser atualizada. Cada versão tem data. Quando houver mudança relevante, o sistema
        pedirá um novo aceite no próximo acesso. Veja também os{" "}
        <Link className="font-medium text-[color:var(--primary)] underline" to="/termos">
          Termos de Uso
        </Link>
        .
      </p>
    ),
  },
]

export function PrivacyPage() {
  return (
    <LegalDocumentPage
      title="Política de Privacidade"
      intro={
        <p>
          Esta política explica quais dados pessoais o Unyx Enterprise trata, para quê, com quem compartilha, por
          quanto tempo guarda e como você pode exercer seus direitos, conforme a Lei Geral de Proteção de Dados
          (Lei nº 13.709/2018).
        </p>
      }
      sections={sections}
    />
  )
}
