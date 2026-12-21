#!/usr/bin/env bash
# NetBoxKit - paasnbh.sh (双核 + Argo + 订阅模式)
# 完全自控版本，拉取并强校验 manifest.sha256 后执行自控仓库中的 netbox.sh
set -euo pipefail

export REPO_RAW_BASE="https://raw.githubusercontent.com/amydog33/amydog1/main"
export vmpt="${vmpt:-8003}"
export vwpt="${vwpt:-8002}"
export sub="${sub:-yes}"
export argo_mode="temp"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${TMP_DIR}/netbox.sh" "${REPO_RAW_BASE}/netbox.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${TMP_DIR}/manifest.sha256" "${REPO_RAW_BASE}/manifest.sha256"

EXPECTED_SHA="$(awk '$2 == "netbox.sh" {print $1; exit}' "${TMP_DIR}/manifest.sha256")"
ACTUAL_SHA="$(sha256sum "${TMP_DIR}/netbox.sh" | awk '{print $1}')"
if [[ -z "${EXPECTED_SHA}" || "${ACTUAL_SHA}" != "${EXPECTED_SHA}" ]]; then
  echo "[ERR] netbox.sh SHA-256 校验失败，拒绝执行！" >&2
  exit 1
fi

bash "${TMP_DIR}/netbox.sh" install
