// Cloudflare Workers 自控反代与订阅转发模板（_worker.js）
// 1:1 复刻 ArgoSBX 的 Workers 入口，指向你自己的自控域名，零第三方域名依赖

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originHost = env.ORIGIN_HOST || 'argo.example.com';

    // WebSocket 流量代理回源到你的自控 Argo 域名或回源站
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const targetUrl = new URL(request.url);
      targetUrl.hostname = originHost;
      targetUrl.protocol = 'https:';
      return fetch(new Request(targetUrl, request));
    }

    // 健康检查页（不泄露真实配置与密钥）
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('Private ArgoSBX Worker Ready', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    return new Response('Not Found', { status: 404 });
  },
};
