#!/usr/bin/env bash
# Gera o pacote da versão congelada: arquivo .zip do código na tag, manifesto com o SHA-256
# de cada arquivo e o resumo do pacote em SHA-256 e SHA-512.
#
# Uso (na raiz do repositório, depois de criar a tag):
#   bash registro_inpi/04_VERSAO_CONGELADA/gerar_manifesto.sh v1.0.0
#
# O pacote fica em registro_inpi/04_VERSAO_CONGELADA/<tag>/ e NÃO é enviado ao git (ver .gitignore).
# Antes de usar o resumo no pedido, confira no manual vigente do INPI qual algoritmo e quais
# arquivos o e-Software exige.
set -euo pipefail

tag="${1:?informe a tag, por exemplo v1.0.0}"
git rev-parse -q --verify "refs/tags/$tag" >/dev/null || { echo "Tag $tag não existe."; exit 1; }

out="registro_inpi/04_VERSAO_CONGELADA/$tag"
mkdir -p "$out"
commit="$(git rev-list -n 1 "$tag")"

git archive --format=zip --prefix="unyx-enterprise-$tag/" -o "$out/unyx-enterprise-$tag.zip" "$tag"

{
  echo "Unyx Enterprise - manifesto da versão $tag"
  echo "Commit: $commit"
  echo "Data do commit: $(git log -1 --format=%cI "$tag")"
  echo "Gerado em: $(date -Iseconds)"
  echo
  echo "SHA-256 de cada arquivo:"
  git ls-tree -r --name-only "$tag" | while IFS= read -r f; do
    printf '%s  %s\n' "$(git show "$tag:$f" | sha256sum | cut -d' ' -f1)" "$f"
  done
} > "$out/manifesto_arquivos.txt"

{
  echo "Tag: $tag"
  echo "Commit: $commit"
  echo "SHA-256 do pacote: $(sha256sum "$out/unyx-enterprise-$tag.zip" | cut -d' ' -f1)"
  echo "SHA-512 do pacote: $(sha512sum "$out/unyx-enterprise-$tag.zip" | cut -d' ' -f1)"
} > "$out/identificacao_commit.txt"

cat "$out/identificacao_commit.txt"
echo "Pacote em $out. Guarde cópias em pelo menos dois lugares fora do computador."
