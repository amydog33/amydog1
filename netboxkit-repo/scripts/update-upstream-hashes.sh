#!/usr/bin/env bash
# 在可信本地环境计算官方 Release 的真实 SHA-256，生成 upstream-hashes.env
set -euo pipefail

XRAY_VERSION="v26.10.31"
SINGBOX_VERSION="v1.13.0"
SINGBOX_VER_NUM="1.13.0"
CLOUDFLARED_VERSION="2026.9.3"
WGCF_VERSION="v2.2.32"
WGCF_VER_NUM="2.2.32"
OUT_FILE="upstream-hashes.env"

calc_sha() {
  curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "$1" \
    | sha256sum | awk '{print $1}'
}

echo "# 由 scripts/update-upstream-hashes.sh 生成，核对官方校验值后提交到私有仓库" > "${OUT_FILE}"
for arch in amd64 arm64; do
  [[ "${arch}" == "amd64" ]] && x_arch="64" || x_arch="arm64-v8a"
  echo "XRAY_SHA256_${arch}=$(calc_sha "https://github.com/XTLS/Xray-core/releases/download/${XRAY_VERSION}/Xray-linux-${x_arch}.zip")" >> "${OUT_FILE}"
  echo "SINGBOX_SHA256_${arch}=$(calc_sha "https://github.com/SagerNet/sing-box/releases/download/${SINGBOX_VERSION}/sing-box-${SINGBOX_VER_NUM}-linux-${arch}.tar.gz")" >> "${OUT_FILE}"
  echo "CLOUDFLARED_SHA256_${arch}=$(calc_sha "https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-${arch}")" >> "${OUT_FILE}"
  echo "WGCF_SHA256_${arch}=$(calc_sha "https://github.com/ViRb3/wgcf/releases/download/${WGCF_VERSION}/wgcf_${WGCF_VER_NUM}_linux_${arch}")" >> "${OUT_FILE}"
done

echo "已生成 ${OUT_FILE}"
