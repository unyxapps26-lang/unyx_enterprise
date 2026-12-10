# Inventário de dependências — Unyx Enterprise

Levantado em 10/12/2026 a partir de `unyx-enterprise/package.json` e `package-lock.json`
(versões efetivamente instaladas). Refazer este levantamento no dia do congelamento da versão.

## 1. Dependências de produção (vão para o aplicativo publicado)

| Componente | Versão | Origem | Licença | Uso no sistema | Ação |
|---|---|---|---|---|---|
| @fontsource-variable/geist | 5.2.8 | Terceiro (npm) | OFL-1.1 | Fonte da interface | Manter (manter aviso da fonte) |
| @supabase/supabase-js | 2.105.1 | Terceiro (npm) | MIT | Cliente do banco/autenticação | Manter |
| @tailwindcss/vite | 4.2.4 | Terceiro (npm) | MIT | Estilos (build) | Manter |
| @tanstack/react-query | 5.100.6 | Terceiro (npm) | MIT | Cache e sincronização de dados | Manter |
| class-variance-authority | 0.7.1 | Terceiro (npm) | Apache-2.0 | Variantes de componentes | Manter |
| clsx | 2.1.1 | Terceiro (npm) | MIT | Classes CSS | Manter |
| jsbarcode | 3.12.3 | Terceiro (npm) | MIT | Código de barras | Manter |
| jspdf | 4.2.1 | Terceiro (npm) | MIT | Geração de PDF | Manter |
| lucide-react | 0.468.0 | Terceiro (npm) | ISC | Ícones | Manter |
| radix-ui | 1.4.3 | Terceiro (npm) | MIT | Componentes acessíveis | Manter |
| react | 19.2.5 | Terceiro (npm) | MIT | Interface | Manter |
| react-dom | 19.2.5 | Terceiro (npm) | MIT | Interface | Manter |
| react-router-dom | 7.17.0 | Terceiro (npm) | MIT | Rotas | Manter |
| read-excel-file | 9.0.7 | Terceiro (npm) | MIT | Importação de planilhas | Manter |
| recharts | 3.8.1 | Terceiro (npm) | MIT | Gráficos | Manter |
| shadcn | 4.6.0 | Terceiro (npm) | MIT | Base de componentes de UI | Manter |
| sonner | 2.0.7 | Terceiro (npm) | MIT | Notificações | Manter |
| svg2pdf.js | 2.8.1 | Terceiro (npm) | MIT | Cartazes em PDF | Manter |
| tailwind-merge | 3.5.0 | Terceiro (npm) | MIT | Classes CSS | Manter |
| tailwindcss | 4.2.4 | Terceiro (npm) | MIT | Estilos | Manter |
| tw-animate-css | 1.4.0 | Terceiro (npm) | MIT | Animações | Manter |
| zustand | 5.0.12 | Terceiro (npm) | MIT | Estado local | Manter |

## 2. Dependências de desenvolvimento (só para construir e testar; não vão para o aplicativo)

| Componente | Versão | Licença |
|---|---|---|
| @axe-core/playwright | 4.13.0 | MPL-2.0 |
| @eslint/js | 10.0.1 | MIT |
| @playwright/test | 1.63.0 | Apache-2.0 |
| @types/jsbarcode | 3.11.4 | MIT |
| @types/node | 24.12.2 | MIT |
| @types/react | 19.2.14 | MIT |
| @types/react-dom | 19.2.3 | MIT |
| @vitejs/plugin-react | 6.0.1 | MIT |
| eslint | 10.2.1 | MIT |
| eslint-plugin-react-hooks | 7.1.1 | MIT |
| eslint-plugin-react-refresh | 0.5.2 | MIT |
| globals | 17.5.0 | MIT |
| supabase | 2.107.0 | MIT |
| typescript | 6.0.3 | Apache-2.0 |
| typescript-eslint | 8.59.1 | MIT |
| vite | 8.0.10 | MIT |
| vitest | 4.1.6 | MIT |

## 3. Dependências indiretas (transitivas) de produção

592 pacotes no total, pelas licenças declaradas no `package-lock.json`:

| Licença | Pacotes | Observação |
|---|---|---|
| MIT | 513 | Permissiva. Exige manter o aviso de copyright. |
| ISC | 37 | Permissiva. |
| MPL-2.0 | 12 | `lightningcss` (ferramenta de build de CSS). Copyleft só no arquivo, e apenas se o arquivo for modificado; não é modificado. |
| BSD-3-Clause / BSD-2-Clause | 13 | Permissivas. |
| Apache-2.0 | 6 | Permissiva, com aviso de patente. |
| BlueOak-1.0.0 | 2 | Permissiva (`isexe`, `minimatch`, ferramentas). |
| (MPL-2.0 OR Apache-2.0) | 1 | `dompurify`: usa-se pela opção Apache-2.0. |
| OFL-1.1 | 1 | Fonte Geist. Pode ser usada e embutida; não pode ser vendida isoladamente. |
| CC-BY-4.0 | 1 | `caniuse-lite` (dados de compatibilidade de navegadores, usado no build). |
| Python-2.0 | 1 | `argparse` (ferramenta de linha de comando). |
| Outras permissivas | 5 | 0BSD, MIT AND Zlib, MIT OR CC0-1.0, MIT AND ISC, `rgbcolor` (MIT). |

**Nenhuma licença GPL, LGPL ou AGPL.** Nenhuma dependência obriga a abrir o código do Unyx Enterprise.

## 4. Serviços e APIs externos

| Serviço | Uso | Situação |
|---|---|---|
| Supabase (Postgres, Auth, Storage, Edge Functions) | Banco de dados, login e funções de servidor | Serviço contratado; o código das tabelas/funções é próprio |
| GitHub Pages / GitHub Actions | Hospedagem do aplicativo web e publicação automática | Serviço de terceiros |
| OpenAI API | Assistente de IA (`supabase/functions/ai-agent`) | Serviço de terceiros, chave guardada como segredo no servidor |
| ViaCEP | Consulta de endereço por CEP | API pública |
| esm.sh | Carrega `supabase-js` nas Edge Functions | CDN pública |
| Atlas (projeto Supabase separado) | Ponte de integração (`atlas-bridge`, `ask-atlas`) | Fora do escopo deste registro (ver matriz de titularidade) |

## 5. Arquivos visuais e conteúdo incluído no repositório

| Arquivo | Origem | Situação | Ação |
|---|---|---|---|
| `src/assets/hero.png` (ilustração da página inicial) | Modelo padrão do Vite (terceiro) | **Não é obra própria** | Substituir por arte própria antes do congelamento |
| `unyx-enterprise/src/assets/react.svg` e `vite.svg`, `icons.svg` na raiz e em `unyx-enterprise/public/` | Modelo padrão do Vite/React | Não usados | Remover |
| `public/templates/cartazes/*.png` (4 modelos de cartaz) | Contêm o logotipo **"Carrossel Supermercados"** e foto de banco de imagens | **Conteúdo de terceiros** | Substituir por modelos próprios ou guardar autorização por escrito do dono da marca e da licença da foto |
| `public/templates/importacoes/*.xlsx` | Planilhas-modelo de checklists | A confirmar | Confirmar que o conteúdo é próprio |
| `favicon.svg` (raiz e `public/`) | A confirmar | A confirmar | Confirmar origem |
| Ícones da interface | `lucide-react` (ISC) | Licença verificada | Manter |
