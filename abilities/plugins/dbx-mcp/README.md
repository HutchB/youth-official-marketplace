# DBX

Connects Youth to the [DBX](https://github.com/t8y2/dbx) MCP server, so the agent can work with the databases you already set up in DBX.

1. Install DBX and add your database connections there.
2. In DBX, open Settings → MCP and choose which connections the agent may use, and whether it may only read, change data, or do everything.
3. Turn on this plugin, then ask: "Using DBX, show me the latest 20 orders in shop."

- **DBX decides what the agent may change.** This plugin does not ask before a write. Choose **Read only** in DBX for databases that must not be changed.
- The first start downloads DBX's official MCP server from npm, so it needs a network connection.
- Rows the agent reads are sent to the model you use.

This plugin is made by the Youth team, not by DBX.

---

把 [DBX](https://github.com/t8y2/dbx) 的 MCP 接进 Youth，让 Agent 使用你在 DBX 里配置好的数据库。

1. 安装 DBX，在里面添加数据库连接。
2. 在 DBX 的「设置 → MCP」里选择 Agent 能用哪些连接，以及只读、数据读写还是完全访问。
3. 启用这个插件，然后说：「用 DBX 查一下 shop 里最近 20 条订单」。

- **Agent 能改什么由 DBX 决定。** 这个插件不会在写入前询问你。不能改的数据库，请在 DBX 里设为**只读**。
- 第一次启动会从 npm 下载 DBX 官方的 MCP，需要联网。
- Agent 读到的数据会发给你使用的模型。

本插件由 Youth 团队制作，不是 DBX 官方出品。

## Develop / 开发

```bash
npm install
npm run build
npm run install:vetta
```
