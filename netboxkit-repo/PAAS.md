# SAP / PaaS 容器环境部署说明（自控版）

本文件对应 NetBoxKit 的容器 / PaaS 部署分支脚本，全部脚本均仅指向你自己的私有仓库 `https://github.com/your-name/netboxkit`。

## 脚本说明

- `paas.sh`：基础 Argo 临时隧道方案（适合无公网入站端口的容器）
- `paash.sh`：Argo + 扩展协议方案（Hysteria2 / AnyTLS 等）
- `paasnb.sh`：sing-box + Argo 组合方案
- `paasnbh.sh`：Xray + sing-box 双核 + Argo + 本地订阅方案
- `container/nodejs/start.sh`：Node.js 容器启动入口
- `_worker.js`：Cloudflare Workers 反向代理入口模板

## 快速启动

```bash
bash <(curl -fsSL --proto '=https' --tlsv1.2 https://raw.githubusercontent.com/your-name/netboxkit/main/paasnbh.sh)
```
