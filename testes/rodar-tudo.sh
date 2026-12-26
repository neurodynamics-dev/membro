#!/usr/bin/env bash
# Roda os testes de navegador, alguns ao mesmo tempo, e resume o resultado.
# Antes: `npm install` nesta pasta e o portal servido da raiz do repositório:
#   (cd .. && python3 -m http.server 8765)
# Uso: bash testes/rodar-tudo.sh             todos (os logs ficam em testes/.logs/)
#      bash testes/rodar-tudo.sh inicio caixa   só estes
#      PARTE=2/4 bash testes/rodar-tudo.sh      a segunda de quatro partes, para dividir entre máquinas ou terminais
#      JUNTOS=1 bash testes/rodar-tudo.sh       um por vez, para tirar dúvida de um teste sensível a tempo
cd "$(dirname "$0")"
mkdir -p .logs
JUNTOS=${JUNTOS:-3}
[ $# -gt 0 ] && lista=("$@") || { lista=(*.mjs); lista=("${lista[@]%.mjs}"); }
if [ -n "$PARTE" ]; then
  i=${PARTE%/*}; n=${PARTE#*/}; parte=(); for k in "${!lista[@]}"; do [ $((k % n)) -eq $((i - 1)) ] && parte+=("${lista[$k]}"); done; lista=("${parte[@]}")
fi
um(){
  timeout 300 node "$1.mjs" > ".logs/$1.log" 2>&1; c=$?
  printf '%-28s exit=%s  %s\n' "$1" "$c" "$(tail -1 ".logs/$1.log" | cut -c1-70)"
  return $c
}
export -f um
# xargs sai com erro se algum teste falhar
printf '%s\n' "${lista[@]}" | xargs -P "$JUNTOS" -I{} bash -c 'um {}' && falhou=0 || falhou=1
# os testes do quiosque regravam as capturas: não entram no commit
git -C .. checkout -- testes/testes/ 2>/dev/null
exit $falhou
