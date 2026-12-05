# Social Pulse

用于采集公开社媒指标的 Chrome 扩展，支持 YouTube 视频和 Shorts、TikTok、Instagram、X 和 Facebook。包含账号管理、采集历史、趋势看板及可选的自建同步服务。采集依赖页面可见数据，覆盖范围受页面加载和平台访问限制影响。

## 安装

1. 克隆仓库，在 Chrome 打开 `chrome://extensions`，开启开发者模式，加载 `extension` 目录。
2. 点击扩展图标，在「管理监控账号」添加自己的账号，再开始采集。

## 可选同步

需要 Node.js 20 或以上。在 PowerShell 将 `$env:EXTENSION_ORIGIN` 设为 `chrome-extension://<扩展ID>`，再从仓库根目录运行 `node server/server.cjs`。服务默认监听 `127.0.0.1:8791`。从本机生成的 `server/data/config.json` 读取 `uploadToken`，填入扩展的同步设置并启用同步。服务器提供只读统计页面。远程部署时需要匹配修改扩展的服务器地址和 manifest 主机权限，并通过 HTTPS 反代提供服务。看板读取无需登录，请按需要限制访问。

MIT 许可证。
