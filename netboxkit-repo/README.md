# NetBoxKit — 自控多核代理工具包

本仓库提供完整的多核代理与隧道部署套件（**6 种 Xray 协议 + 9 种 sing-box 协议 + 15 种 WARP 出站组合 + Cloudflare Argo 临时/固定隧道 + 本地订阅 + 独立一键快捷网站 `index.html`**），但所有仓库地址、更新源、Workers 与容器镜像均完全由你自己控制，零第三方作者依赖。

## 在线快捷面板

- 面板地址：`https://amydog33.github.io/amydog1/`
- 防扫描说明：已启用 `robots.txt`（`Disallow: /`）、`.nojekyll` 与 `noindex, nofollow` 元标签，且页面源码不含任何 VPS IP、UUID 或密钥。

## 当前配置摘要

- 暂未启用入站协议
- Cloudflare Argo：`off`（回源 `vmpt` · 传输 `http2`）
- WARP 出站组合：`local`（默认 服务器本地IP出站）
- 官方锁定版本：Xray `v26.10.31` · sing-box `v1.13.0` · cloudflared `2026.9.3` · wgcf `v2.2.32`

## 一键无交互部署（VPS）

```bash
bash <(curl -fsSL --proto '=https' --tlsv1.2 https://raw.githubusercontent.com/amydog33/amydog1/main/netbox.sh)
```

安装后可使用快捷管理命令：

```bash
nbk list   # 查看节点与运行状态
nbk upx    # 升级 Xray-core 内核
nbk ups    # 升级 sing-box 内核
nbk upa    # 升级 cloudflared 内核
nbk res    # 重启全部服务
nbk del    # 安全卸载并清理
```

## 托管你自己的独立一键快捷网站

将本仓库推送至 GitHub 后，在仓库 **Settings → Pages** 选择 `main` 分支根目录，即可通过上方 `https://amydog33.github.io/amydog1/` 发布属于你自己的 `index.html` 一键命令生成器快捷站。

## Docker Compose 部署

```bash
cp env.example .env
docker compose --env-file .env up -d
```
