# Vercel

See what is live, find out why a deployment failed, and let the agent fix it, publish or roll back with your approval.

- **Deployments:** every deployment with its state, commit, build log and visitor requests.
- **Projects:** what each project has live, since when, and at which address.
- **In a conversation:** a tab with the live version and recent deployments, when the folder is linked to a Vercel project.
- **Let the agent fix it:** hands a failed deployment, with its log, to the agent in your local code.
- **Your approval:** the agent can ask to deploy a preview, redeploy, go live or roll back. Anything that touches the live site asks every time.

You need Youth 0.6.68 or later and the [Vercel CLI](https://vercel.com/docs/cli) 54 or later, signed in with `vercel login`. The plugin can install the CLI for you, which needs Node.js.

- The plugin uses the CLI's sign-in and does not store a token.
- Deploying a preview uploads the linked folder, including files you have not committed. The request shows how many files, and names those that may hold secrets, such as `.env`.
- Environment variables are shown by name only. Logs the agent reads are sent to the model you use. Common secrets are hidden first, but not every one can be recognized.
- Deleting, domains, environment variable changes and billing are not included.

This plugin is made by the Youth team, not by Vercel.

---

看清 Vercel 上线了什么、部署为什么失败，让 Agent 来修，发布和回滚都由你批准。

- **部署**：每次部署的状态、提交、构建日志和访问日志。
- **项目**：每个项目线上是哪个版本、什么时候上线、网址是什么。
- **对话里**：文件夹关联了 Vercel 项目时，侧边会出现标签页，显示线上版本和最近部署。
- **交给 Agent 修复**：把失败的部署连同日志交给 Agent，在你的本地代码里处理。
- **由你批准**：Agent 可以请求发布预览、重新部署、上线或回滚。影响线上网站的操作每次都会问你。

需要 Youth 0.6.68 或更高版本，以及 54 或更高版本的 [Vercel CLI](https://vercel.com/docs/cli)，并用 `vercel login` 登录。插件可以帮你安装 CLI，需要电脑上有 Node.js。

- 插件直接使用 CLI 的登录，不保存令牌。
- 发布预览会上传关联的文件夹，包括还没提交的文件。请求里会写明文件数量，并列出 `.env` 这类可能含有密钥的文件。
- 环境变量只显示名称。Agent 读到的日志会发给你使用的模型，常见的密钥会先遮住，但无法保证全部认出。
- 不包括删除、域名、修改环境变量和账单。

本插件由 Youth 团队制作，不是 Vercel 官方出品。

## Develop / 开发

```bash
npm install
npm test
npm run build
npm run install:vetta
```

How it is built, and what must not change / 结构与安全边界: [docs/architecture.md](docs/architecture.md)
