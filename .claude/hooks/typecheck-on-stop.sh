#!/usr/bin/env bash
# Stop hook: roda `tsc --noEmit` quando há .ts/.tsx alterado e devolve os erros ao
# Claude antes de ele encerrar. Pula se nada mudou desde a última checagem aprovada.
set -u
input=$(cat)
# Já está continuando por causa deste hook: não bloqueia de novo (evita laço).
echo "$input" | grep -qE '"stop_hook_active"[[:space:]]*:[[:space:]]*true' && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -x node_modules/.bin/tsc ] || exit 0

arquivos() { { git diff --name-only --diff-filter=d HEAD; git ls-files --others --exclude-standard; } 2>/dev/null | grep -E '\.(ts|tsx|mts)$'; }
[ -z "$(arquivos)" ] && exit 0

stamp_file="${TMPDIR:-/tmp}/typecheck-ok-$(pwd | shasum | cut -c1-12)"
stamp=$(arquivos | tr '\n' '\0' | xargs -0 shasum | shasum | cut -d' ' -f1)
[ -f "$stamp_file" ] && [ "$(cat "$stamp_file")" = "$stamp" ] && exit 0

if out=$(node_modules/.bin/tsc --noEmit 2>&1); then
  echo "$stamp" > "$stamp_file"
  exit 0
fi
printf '%s' "$out" | grep -E 'error TS' | head -20 | node -e '
const erros = require("fs").readFileSync(0, "utf8");
console.log(JSON.stringify({ decision: "block", reason: "Typecheck falhou (tsc --noEmit). Corrija antes de encerrar:\n" + erros }));'
