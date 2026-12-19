# Private ArgoSBX — 1:1 自控复刻版

本仓库 1:1 复刻 ArgoSBX 的完整文件结构与功能（**6 种 Xray 协议 + 9 种 sing-box 协议 + 15 种 WARP 出站组合 + Cloudflare Argo 临时/固定隧道 + 本地订阅 + 独立一键快捷网站 `index.html`**），但所有仓库地址、更新源、Workers 与容器镜像均完全由你自己控制，零第三方作者依赖。

## 当前配置摘要

- `vlpt`：端口 `443`
- `xhpt`：端口 `8443`
- `vwpt`：端口 `8002`
- `vmpt`：端口 `8003`
- `hypt`：端口 `24443`
- `anpt`：端口 `26443`
- Cloudflare Argo：`fixed`（回源 `vmpt` · 传输 `http2`）
- WARP 出站组合：`s`（1. Sing-box WARP 双栈 / Xray 本地）
- 官方锁定版本：Xray `v26.10.31` · sing-box `v1.13.0` · cloudflared `2026.9.3` · wgcf `v2.2.32`

## 一键无交互部署（VPS）

```bash
bash <(curl -fsSL --proto '=https' --tlsv1.2 https://raw.githubusercontent.com/your-name/private-argosbx/main/argosbx.sh)
```

安装后可使用快捷管理命令：

```bash
asbx list   # 查看节点与运行状态
asbx upx    # 升级 Xray-core 内核
asbx ups    # 升级 sing-box 内核
asbx upa    # 升级 cloudflared 内核
asbx res    # 重启全部服务
asbx del    # 安全卸载并清理
```

## 托管你自己的独立一键快捷网站

将本仓库推送至 GitHub 后，在仓库 **Settings → Pages** 选择 `main` 分支根目录，即可发布属于你自己的 `index.html` 一键命令生成器快捷站（完全替代第三方网页生成器）。

## Docker Compose 部署

```bash
cp env.example .env
docker compose --env-file .env up -d
```
