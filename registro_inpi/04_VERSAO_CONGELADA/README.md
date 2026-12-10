# Congelamento da versão

Ainda **não** congelado. Só congelar depois de resolver as pendências marcadas como REPROVADO
ou PENDENTE no `README.md` desta pasta (`registro_inpi/README.md`).

## Passos

1. Resolver as pendências críticas e publicar a versão final na `main`.
2. Criar a tag no commit escolhido e enviá-la:
   ```bash
   git tag -a v1.0.0 -m "Unyx Enterprise 1.0.0 - versão do registro no INPI"
   git push origin v1.0.0
   ```
3. Gerar o pacote, o manifesto e os resumos:
   ```bash
   bash registro_inpi/04_VERSAO_CONGELADA/gerar_manifesto.sh v1.0.0
   ```
4. Exportar o banco do Supabase (estrutura e funções, sem dados de clientes) e guardar junto do
   pacote, para provar que o banco em produção bate com os scripts versionados.
5. Copiar a pasta `registro_inpi/04_VERSAO_CONGELADA/v1.0.0/` para pelo menos dois lugares
   fora do computador (por exemplo, disco externo e nuvem privada).
6. Anotar aqui: data, tag, commit, resumo usado no pedido.
7. **Não alterar** o pacote depois de gerar o resumo usado no pedido. Mudanças no sistema
   seguem normalmente em versões novas; o pacote da tag fica guardado como está.

## Registro do congelamento

| Campo | Valor |
|---|---|
| Data | — |
| Tag | — |
| Commit | — |
| Algoritmo e resumo usados no pedido | — |
| Responsável | [NOME COMPLETO DO TITULAR] |
