# 完全自控的多核容器镜像（仅拉取官方 Release，严格 TLS 校验）
FROM alpine:3.21

ARG TARGETARCH=amd64
ENV XRAY_VERSION="v26.10.31" \
    SINGBOX_VERSION="v1.13.0" \
    SINGBOX_VER_NUM="1.13.0" \
    CLOUDFLARED_VERSION="2026.9.3"

RUN apk add --no-cache ca-certificates curl jq tar unzip tzdata \
    && mkdir -p /usr/local/bin /etc/private-argosbx/xray /etc/private-argosbx/sing-box /etc/private-argosbx/certs

RUN set -euo pipefail; \
    case "${TARGETARCH}" in \
      amd64) XRAY_ARCH="64"; SB_ARCH="amd64"; CF_ARCH="amd64" ;; \
      arm64) XRAY_ARCH="arm64-v8a"; SB_ARCH="arm64"; CF_ARCH="arm64" ;; \
      *) echo "Unsupported arch: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /tmp/xray.zip "https://github.com/XTLS/Xray-core/releases/download/${XRAY_VERSION}/Xray-linux-${XRAY_ARCH}.zip"; \
    unzip -q -o /tmp/xray.zip xray geoip.dat geosite.dat -d /usr/local/bin; \
    rm -f /tmp/xray.zip; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /tmp/sb.tar.gz "https://github.com/SagerNet/sing-box/releases/download/${SINGBOX_VERSION}/sing-box-${SINGBOX_VER_NUM}-linux-${SB_ARCH}.tar.gz"; \
    tar -xzf /tmp/sb.tar.gz -C /tmp; \
    mv "/tmp/sing-box-${SINGBOX_VER_NUM}-linux-${SB_ARCH}/sing-box" /usr/local/bin/sing-box; \
    rm -rf /tmp/sb.tar.gz /tmp/sing-box-*; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /usr/local/bin/cloudflared "https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-${CF_ARCH}"; \
    chmod +x /usr/local/bin/xray /usr/local/bin/sing-box /usr/local/bin/cloudflared

WORKDIR /etc/private-argosbx
CMD ["sing-box", "version"]
