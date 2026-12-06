#!/bin/bash
# Script de migração de uploads VPS → Bunny Storage
# Uso: ./scripts/migrate-uploads-to-bunny.sh
#
# Pré-requisitos:
#   - Acesso SSH ao VPS (root@31.97.15.90)
#   - Variáveis de ambiente configuradas (ou edite abaixo):
#     BUNNY_STORAGE_ZONE, BUNNY_API_KEY, BUNNY_STORAGE_ENDPOINT

set -euo pipefail

VPS_HOST="root@31.97.15.90"
VPS_UPLOADS_PATH="/home/vendedor/vendedor-prime/uploads"
LOCAL_UPLOADS_DIR="/tmp/vendedor-uploads-migration"

BUNNY_ZONE="${BUNNY_STORAGE_ZONE:-}"
BUNNY_KEY="${BUNNY_API_KEY:-}"
BUNNY_ENDPOINT="${BUNNY_STORAGE_ENDPOINT:-https://sa.storage.bunnycdn.com}"

if [ -z "$BUNNY_ZONE" ] || [ -z "$BUNNY_KEY" ]; then
  echo "Configure as variáveis de ambiente:"
  echo "  export BUNNY_STORAGE_ZONE=vendedor-prime"
  echo "  export BUNNY_API_KEY=sua-api-key"
  echo "  export BUNNY_STORAGE_ENDPOINT=https://sa.storage.bunnycdn.com"
  exit 1
fi

echo "=== Migração de Uploads: VPS → Bunny Storage ==="
echo ""

# Step 1: Baixar uploads do VPS
echo "[1/3] Baixando uploads do VPS..."
mkdir -p "$LOCAL_UPLOADS_DIR"
rsync -avz --progress "$VPS_HOST:$VPS_UPLOADS_PATH/" "$LOCAL_UPLOADS_DIR/" --exclude='tmp/' --exclude='nfe/'
echo "  Arquivos baixados em: $LOCAL_UPLOADS_DIR"

# Step 2: Upload para Bunny Storage
echo "[2/3] Enviando para Bunny Storage..."
SUCCESS=0
FAIL=0
TOTAL=$(find "$LOCAL_UPLOADS_DIR" -type f | wc -l | tr -d ' ')
CURRENT=0

find "$LOCAL_UPLOADS_DIR" -type f | while read -r filepath; do
  CURRENT=$((CURRENT + 1))
  filename=$(basename "$filepath")

  # Detectar content-type
  mime=$(file --mime-type -b "$filepath" 2>/dev/null || echo "application/octet-stream")

  echo -ne "  [$CURRENT/$TOTAL] $filename... "

  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
    -X PUT \
    "$BUNNY_ENDPOINT/$BUNNY_ZONE/uploads/$filename" \
    -H "AccessKey: $BUNNY_KEY" \
    -H "Content-Type: $mime" \
    --data-binary "@$filepath")

  if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
    echo "OK"
    SUCCESS=$((SUCCESS + 1))
  else
    echo "FALHOU (HTTP $HTTP_CODE)"
    FAIL=$((FAIL + 1))
  fi
done

# Step 3: Resumo
echo ""
echo "[3/3] Resumo da migração"
echo "  Total de arquivos: $TOTAL"
echo "  Sucesso: $SUCCESS"
echo "  Falhas: $FAIL"
echo ""

if [ "$FAIL" -gt 0 ]; then
  echo "ATENÇÃO: Alguns arquivos falharam. Execute novamente para tentar os restantes."
else
  echo "=== Migração de uploads concluída com sucesso! ==="
fi

echo ""
echo "Os arquivos locais estão em $LOCAL_UPLOADS_DIR"
echo "Remova quando confirmar que tudo está OK: rm -rf $LOCAL_UPLOADS_DIR"
