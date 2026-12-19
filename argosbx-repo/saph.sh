#!/usr/bin/env bash
# Private ArgoSBX - saph.sh (PaaS 扩展协议模式)
# 完全自控版本，仅拉取你私有仓库中的 argosbx.sh
set -euo pipefail

export REPO_RAW_BASE="https://raw.githubusercontent.com/your-name/private-argosbx/main"
export hypt="${hypt:-24443}"
export anpt="${anpt:-26443}"
export argo_mode="temp"

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "${TMP_SCRIPT}"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${TMP_SCRIPT}" "${REPO_RAW_BASE}/argosbx.sh"

bash "${TMP_SCRIPT}" install
