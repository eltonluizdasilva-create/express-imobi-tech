#!/usr/bin/env bash
# scripts/backup-firestore.sh
# Exporta a base do Cloud Firestore para um bucket do Cloud Storage (GCS).
# Uso:
#   ./scripts/backup-firestore.sh [NOME_DO_BUCKET] [PROJECT_ID]
# ou definir as variáveis de ambiente FIRESTORE_BACKUP_BUCKET e GCP_PROJECT_ID.

set -euo pipefail

DATA_BACKUP="$(date +%F)"
PROJECT_ID="${2:-${GCP_PROJECT_ID:-express-ai-automation}}"
BUCKET_NAME="${1:-${FIRESTORE_BACKUP_BUCKET:-${PROJECT_ID}-firestore-backups}}"

# Remove prefixo gs:// caso o usuário tenha passado no argumento
BUCKET_NAME="${BUCKET_NAME#gs://}"

DESTINO="gs://${BUCKET_NAME}/backup-${DATA_BACKUP}"

echo "========================================================"
echo "Iniciando export do Firestore"
echo "Projeto : ${PROJECT_ID}"
echo "Destino : ${DESTINO}"
echo "Data    : ${DATA_BACKUP}"
echo "========================================================"

# Executa o export via gcloud
gcloud firestore export "${DESTINO}" --project="${PROJECT_ID}"

echo "Backup do Firestore concluído com sucesso em: ${DESTINO}"
