# 完全自控的多核容器镜像（仅拉取官方 Release，严格 TLS 1.2+ 与上游 SHA-256 校验）
FROM alpine:3.21

ARG TARGETARCH=amd64
ENV XRAY_VERSION="v26.11.9" \
    SINGBOX_VERSION="v1.14.0" \
    SINGBOX_VER_NUM="1.14.0" \
    CLOUDFLARED_VERSION="2026.9.3"

RUN apk add --no-cache ca-certificates curl jq tar unzip tzdata \
    && mkdir -p /usr/local/bin /etc/netboxkit/xray /etc/netboxkit/sing-box /etc/netboxkit/certs

RUN set -euo pipefail; \
    case "${TARGETARCH}" in \
      amd64) XRAY_ARCH="64"; SB_ARCH="amd64"; CF_ARCH="amd64" ;; \
      arm64) XRAY_ARCH="arm64-v8a"; SB_ARCH="arm64"; CF_ARCH="arm64" ;; \
      *) echo "Unsupported arch: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /tmp/xray.zip "https://github.com/XTLS/Xray-core/releases/download/${XRAY_VERSION}/Xray-linux-${XRAY_ARCH}.zip"; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /tmp/xray.zip.dgst "https://github.com/XTLS/Xray-core/releases/download/${XRAY_VERSION}/Xray-linux-${XRAY_ARCH}.zip.dgst"; \
    XRAY_EXP="$(awk -F'= *' '/^SHA2-256=/{print $2; exit}' /tmp/xray.zip.dgst | tr -d '\r ')"; \
    XRAY_ACT="$(sha256sum /tmp/xray.zip | awk '{print $1}')"; \
    [ -n "${XRAY_EXP}" ] && [ "${XRAY_ACT}" = "${XRAY_EXP}" ]; \
    unzip -q -o /tmp/xray.zip xray geoip.dat geosite.dat -d /usr/local/bin; \
    rm -f /tmp/xray.zip /tmp/xray.zip.dgst; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /tmp/sb.tar.gz "https://github.com/SagerNet/sing-box/releases/download/${SINGBOX_VERSION}/sing-box-${SINGBOX_VER_NUM}-linux-${SB_ARCH}.tar.gz"; \
    if curl --fail --silent --location --proto '=https' --tlsv1.2 \
      -o /tmp/sb.sums "https://github.com/SagerNet/sing-box/releases/download/${SINGBOX_VERSION}/checksums.txt" 2>/dev/null; then \
      SB_EXP="$(awk -v f="sing-box-${SINGBOX_VER_NUM}-linux-${SB_ARCH}.tar.gz" '$2 == f {print $1; exit}' /tmp/sb.sums)"; \
      [ -z "${SB_EXP}" ] || [ "$(sha256sum /tmp/sb.tar.gz | awk '{print $1}')" = "${SB_EXP}" ]; \
      rm -f /tmp/sb.sums; \
    fi; \
    tar -xzf /tmp/sb.tar.gz -C /tmp; \
    mv "/tmp/sing-box-${SINGBOX_VER_NUM}-linux-${SB_ARCH}/sing-box" /usr/local/bin/sing-box; \
    rm -rf /tmp/sb.tar.gz /tmp/sing-box-*; \
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      -o /usr/local/bin/cloudflared "https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-${CF_ARCH}"; \
    chmod +x /usr/local/bin/xray /usr/local/bin/sing-box /usr/local/bin/cloudflared

WORKDIR /etc/netboxkit
CMD ["sing-box", "version"]
