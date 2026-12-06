#!/usr/bin/env bash
# Evidence for the GiftPot purchase-key gate: tests, build, audits, README deployment order.
# Writes logs only to /tmp/giftpot-evidence-out; never touches the repo, production or secrets.
OUT=/tmp/giftpot-evidence-out
mkdir -p "$OUT"
FAIL=0
ok() { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; FAIL=1; }

# 1. Tests: must show 8 files and 114 tests passing.
npm test > "$OUT/test.log" 2>&1
TEST_EXIT=$?
sed -i "s/\x1b\[[0-9;]*m//g" "$OUT/test.log"
TEST_LINE=$(grep -E "^ *(Test Files|Tests) " "$OUT/test.log" | tr -s " " | sed "s/^ //" | paste -sd " " -)
echo "== npm test (vitest run) =="
echo "$TEST_LINE"
if [ "$TEST_EXIT" -eq 0 ] && echo "$TEST_LINE" | grep -q "Test Files 8 passed (8)" && echo "$TEST_LINE" | grep -q "Tests 114 passed (114)"; then ok "tests 8 files / 114 tests"; else bad "tests (exit $TEST_EXIT)"; fi

# 2. Build: typecheck, then vite build into /tmp only (the repo's dist/ is left alone).
echo "== build (tsc --noEmit && vite build -> $OUT/dist) =="
VITE_CONVEX_URL=https://placeholder.convex.cloud npx tsc --noEmit > "$OUT/build.log" 2>&1 \
  && VITE_CONVEX_URL=https://placeholder.convex.cloud npx vite build --outDir "$OUT/dist" --emptyOutDir >> "$OUT/build.log" 2>&1
BUILD_EXIT=$?
grep -E "built in|error" "$OUT/build.log" | tail -3
if [ "$BUILD_EXIT" -eq 0 ] && [ -f "$OUT/dist/index.html" ]; then ok "build"; else bad "build (exit $BUILD_EXIT)"; fi

# 3. Audits: full and production-only, both must report 0 vulnerabilities.
echo "== npm audit (full) =="
npm audit > "$OUT/audit-full.log" 2>&1; grep -E "^found " "$OUT/audit-full.log"
echo "== npm audit --omit=dev (prod) =="
npm audit --omit=dev > "$OUT/audit-prod.log" 2>&1; grep -E "^found " "$OUT/audit-prod.log"
if grep -q "^found 0 vulnerabilities" "$OUT/audit-full.log"; then ok "audit full 0"; else bad "audit full"; fi
if grep -q "^found 0 vulnerabilities" "$OUT/audit-prod.log"; then ok "audit prod 0"; else bad "audit prod"; fi

# 4. ws override pinned to 8.23.0 in package.json and lockfile.
if grep -q '"ws": "8.23.0"' package.json && grep -A1 '"node_modules/ws"' package-lock.json | grep -q '"version": "8.23.0"'; then ok "ws 8.23.0 override"; else bad "ws override"; fi

# 5. README deployment-order header and steps 0-5 in sequence.
echo "== README deployment order =="
HEADER=$(grep -n "^### Deployment order for a batch" README.md)
echo "$HEADER"
STEPS=$(grep -oE "^[0-5]\. " README.md | tr -d '. ' | paste -sd ' ' -)
echo "steps in order: $STEPS"
if [ -n "$HEADER" ] && [ "$STEPS" = "0 1 2 3 4 5" ]; then ok "deployment order header + steps 0-5"; else bad "deployment order"; fi

echo "== summary =="
if [ "$FAIL" -eq 0 ]; then echo "ALL CHECKS PASS"; else echo "SOME CHECKS FAILED"; fi
exit "$FAIL"
