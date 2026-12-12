# Registro do Unyx Enterprise no INPI — dossiê

Preparação do Registro de Programa de Computador do **Unyx Enterprise**, conforme o
"Plano de Auditoria e Preparação para Registro no INPI" (versão 1.0, 10/12/2026).
A marca UNYX DIGITAL e o Atlas não entram nesta pasta.

Situação em 10/12/2026. Status: **APROVADO** (verificado e com evidência), **PENDENTE**
(falta informação ou documento), **REPROVADO** (impede avançar), **N/A**.

## Conteúdo

| Pasta | Arquivo | Conteúdo |
|---|---|---|
| 00_IDENTIFICACAO | `ficha_do_software.md` | Nome, stack, URLs, titular |
| | `historico_de_versoes.md` | Commits por mês e marcos |
| 01_ARQUITETURA | `arquitetura_tecnica.md` | Componentes, perfis, integrações, build |
| | `modulos_e_funcionalidades.md` | Todos os módulos e rotas |
| | `modelo_de_dados.md` | Tabelas por script SQL |
| 02_AUDITORIA | `inventario_dependencias.md` | Bibliotecas, licenças, serviços, arquivos visuais |
| | `matriz_titularidade.md` | Autores, uso de IA, titularidade por parte |
| | `auditoria_codigo.md` | Repositório, segredos, segurança mínima |
| 03_EVIDENCIAS | `capturas_de_tela/` | Telas datadas |
| | `historico_repositorio/commits.txt` | Histórico git completo (340 commits) |
| 04_VERSAO_CONGELADA | `README.md`, `gerar_manifesto.sh` | Como congelar e gerar o pacote e os resumos |

A licença do software está em `/LICENSE` (proprietária, todos os direitos reservados).

## Portão de aprovação do software (item 11.1 do plano)

| Item | Status | Observação |
|---|---|---|
| Versão estável e identificada | PENDENTE | Sem tag; congelar depois das pendências abaixo |
| Código-fonte completo preservado | PENDENTE | Falta o código da Edge Function `entregas` (publicada, não versionada) |
| Backup testado | PENDENTE | Fazer cópia offline e testar reconstrução (`npm ci && npm run build`) a partir dela |
| Arquitetura e módulos documentados | APROVADO | `01_ARQUITETURA/` |
| Testes funcionais concluídos | PENDENTE | Auditoria funcional do item 5 do plano com usuário de teste; testes automatizados existem (45 unidade + 10 e2e) |
| Falhas críticas resolvidas | PENDENTE | Depende da auditoria funcional |
| Inventário de dependências concluído | APROVADO | Nenhuma licença copyleft forte |
| Licenças verificadas | APROVADO | `hero.png` e os 4 modelos de cartaz de terceiros foram removidos do app em 2026-12-11 (cópia guardada fora do repositório) |
| Titularidade documentada | PENDENTE | Provar que as 3 contas de autor são do titular; orientação jurídica sobre o uso de IA |
| Colaboradores e cessões regularizados | N/A | Não há colaboradores humanos além do titular (declarado pelo titular) |
| Certificado ICP-Brasil válido | PENDENTE | e-CPF do titular |
| Documentos do INPI preparados | PENDENTE | GRU (código 730), DV, resumo HASH após o congelamento |

## Próximos passos, em ordem

1. ~~Substituir a ilustração `hero.png` e os 4 modelos de cartaz~~ — removidos em 2026-12-11; o editor de cartazes usa só artes importadas pelo cliente.
2. Trazer o código da Edge Function `entregas` para `supabase/functions/`.
3. Decidir se a ponte do Atlas entra no pacote do Enterprise.
4. Decidir a visibilidade dos repositórios (ver `02_AUDITORIA/auditoria_codigo.md`, seção 4).
5. Guardar as provas das 3 contas de autor; consultar advogado sobre o uso de IA.
6. Fazer a auditoria funcional com um usuário de teste e capturar as telas internas.
7. Congelar a versão (`04_VERSAO_CONGELADA/README.md`).
8. Certificado e-CPF, GRU, Declaração de Veracidade e protocolo no e-Software.

Este dossiê é documentação de apoio. Não é parecer jurídico.
