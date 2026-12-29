#!/usr/bin/env bash
# Testes de firestore.rules e storage.rules no emulador, que exige Java 21+. No macOS usa o
# openjdk@21 do Homebrew se o java padrão for mais antigo (`brew install openjdk@21`).
# Projeto "demo-*" nunca fala com o Firebase real.
set -euo pipefail
JDK21="/opt/homebrew/opt/openjdk@21"
if [ -d "$JDK21" ] && ! java -version 2>&1 | grep -qE 'version "(2[1-9]|[3-9][0-9])'; then
  export JAVA_HOME="$JDK21"
  export PATH="$JDK21/bin:$PATH"
fi
exec firebase emulators:exec --only firestore,storage --project demo-projeto "vitest run --project rules"
