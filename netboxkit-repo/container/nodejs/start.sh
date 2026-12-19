#!/usr/bin/env bash
# container/nodejs/start.sh — Node.js / PaaS 容器无交互启动脚本（自控版）
set -euo pipefail

APP_HOME="${APP_HOME:-/tmp/netboxkit}"
mkdir -p "${APP_HOME}"

export vmpt="${vmpt:-8003}"
export argo="${argo:-vmpt}"
export argo_mode="${argo_mode:-fixed}"
export agqc="${agqc:-http2}"
export sub="${sub:-yes}"
export subid="${subid:-my-sub-token}"
export subpt="${subpt:-18080}"

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  -o "${APP_HOME}/netbox.sh" "https://raw.githubusercontent.com/your-name/netboxkit/main/netbox.sh"

chmod +x "${APP_HOME}/netbox.sh"
exec bash "${APP_HOME}/netbox.sh" install
