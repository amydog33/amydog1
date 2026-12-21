#!/usr/bin/env bash
# container/nodejs/start.sh — Node.js / PaaS 容器无交互启动脚本（自控版）
set -euo pipefail

APP_HOME="${APP_HOME:-/tmp/netboxkit}"
mkdir -p "${APP_HOME}"

export vmpt="${vmpt:-8003}"
export argo="${argo:-vmpt}"
export argo_mode="${argo_mode:-temp}"
export agqc="${agqc:-http2}"
export sub="${sub:-no}"
export subid="${subid:-}"
export subpt="${subpt:-18080}"

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${APP_HOME}/netbox.sh" "https://raw.githubusercontent.com/amydog33/amydog1/main/netbox.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${APP_HOME}/manifest.sha256" "https://raw.githubusercontent.com/amydog33/amydog1/main/manifest.sha256"

EXPECTED_SHA="$(awk '$2 == "netbox.sh" {print $1; exit}' "${APP_HOME}/manifest.sha256")"
ACTUAL_SHA="$(sha256sum "${APP_HOME}/netbox.sh" | awk '{print $1}')"
if [[ -z "${EXPECTED_SHA}" || "${ACTUAL_SHA}" != "${EXPECTED_SHA}" ]]; then
  echo "[ERR] netbox.sh SHA-256 校验失败，拒绝启动！" >&2
  exit 1
fi

chmod +x "${APP_HOME}/netbox.sh"
exec bash "${APP_HOME}/netbox.sh" install
