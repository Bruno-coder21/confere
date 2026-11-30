#!/usr/bin/env bash
# Roda as checagens rápidas quando o Claude termina.
# Modo em .claude/verify-mode: off | observe | enforce (padrão: observe)
set -u
INPUT=$(cat)
DIR="${CLAUDE_PROJECT_DIR:-.}"
cd "$DIR" || exit 0
MODE=$(cat .claude/verify-mode 2>/dev/null || echo observe)
[ "$MODE" = "off" ] && exit 0
# Só roda se houver mudança no código
[ -z "$(git status --porcelain 2>/dev/null)" ] && exit 0
SESSION=$(echo "$INPUT" | jq -r '.session_id // "sem-sessao"' 2>/dev/null || echo sem-sessao)
COUNT_FILE=".claude/.verify-blocks-$SESSION"
OUT=$( { npm run build --silent && npm test --silent && npm run placar --silent; } 2>&1 )
STATUS=$?
if [ $STATUS -eq 0 ]; then rm -f "$COUNT_FILE"; exit 0; fi
echo "$(date -Iseconds) [$MODE] checagem falhou: $(echo "$OUT" | tail -n 15 | tr '\n' ' ')" >> .claude/verify.log
[ "$MODE" = "observe" ] && exit 0
# Válvula de escape: depois de 2 bloqueios na sessão, deixa passar
COUNT=$(cat "$COUNT_FILE" 2>/dev/null || echo 0)
if [ "$COUNT" -ge 2 ]; then rm -f "$COUNT_FILE"; exit 0; fi
echo $((COUNT+1)) > "$COUNT_FILE"
echo "As checagens falharam. Corrija antes de terminar (rodada $((COUNT+1)) de 2):" >&2
echo "$OUT" | tail -n 40 >&2
exit 2
