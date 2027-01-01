# Vercel 插件：结构与边界

- 需要 Youth Desktop 0.6.68 或更高（Plugin API `^2.23.0`）。
- 需要 Vercel CLI 54 或更高并已登录。接口和参数是对照 54.21.0 核实的。

界面有三处：侧边栏的 Vercel 页面（部署 / 项目 / 操作记录）、对话活动面板里的标签页、对话里的审批卡片。

## 目录

```text
src/index.tsx                  插件装配
src/console-deck.ts            一次激活拥有的全部状态
src/domain/
  vercel-client.ts             CLI 的唯一出口
  vercel-parsers.ts            校验并裁剪返回内容，丢掉环境变量的值
  vercel-failure.ts            把 CLI 报错归类成能解释的问题
  vercel-store.ts              账号、团队、项目和部署列表
  vercel-operations.ts         四种操作的参数、影响范围、上传目录
  operation-gate.ts            所有改动的唯一入口
  deployment-actions.ts        某次部署能做什么
  project-link.ts folder-book.ts   文件夹与 Vercel 项目的对应关系
  shell-command-check.ts       Agent 终端命令的检查
  redaction.ts log-redaction.ts    脱敏
src/features/                  页面（deployments / projects / operations / approvals / project-panel / workspace）
src/tools/                     3 个 Agent 工具与终端拦截的注册
preview/                       本地预览
```

## 为什么用 CLI

- 官方 MCP（`https://mcp.vercel.com`）要在客户端里登录，而 Youth 目前没有给「插件自带的 MCP」提供登录入口。
- 走 OAuth 要先注册 Vercel App，公开的权限列表里也没看到项目和部署。
- CLI 直接用用户已有的登录，插件不接触令牌。

读取大多用 `vercel api`（在 54 版里标为 beta），全部集中在 `vercel-client.ts`。

## 两条命令通道

| 通道 | 用于 | 限制 |
| --- | --- | --- |
| `ctx.command.run` | 读取 | 输出上限 10 MB，最长 120 秒 |
| `ctx.cliProviders` | 检测、安装 CLI，执行改动 | 只保留最后 64 KB 输出，最长 30 分钟 |

## 改动怎样执行

`OperationGate.submit(operation, actor, reason)`：

1. 读取当前账号和项目，记下线上版本。读不到就不受理。
2. 用户自己点的直接执行（界面已弹过确认框）；Agent 的请求等用户批准，10 分钟过期。
3. 批准后重新核对账号、线上版本、部署和文件夹关联，有变化就作废。
4. 执行。发布和重新部署只等到 Vercel 开始构建；上线和回滚从项目的 `lastAliasRequest` 确认，最多等 90 秒，没等到会如实写「还没确认生效」。

| 操作 | 影响 | 能否记住 |
| --- | --- | --- |
| 发布预览 | 不影响线上；项目从未上线过时会直接上线 | 可以，含疑似密钥文件或会直接上线时不行 |
| 重新部署预览版 | 不影响线上 | 可以 |
| 重新部署生产版或自定义环境 | 影响 | 不行 |
| 上线预览版 | 用生产设置重新构建后替换线上 | 不行 |
| 上线生产版 | 直接切换，并恢复自动上线 | 不行 |
| 回滚 | 直接切换，之后 Vercel 停止自动上线 | 不行 |

「记住」只在本次对话、同一项目、同一操作（发布时还要同一文件夹）内有效，重启后清空。

发布预览前先运行 `vercel deploy --dry` 试算，超过 15,000 个文件或 1 GB 就不提交。这是插件自己的保护线，不是 Vercel 的限制。项目设了根目录、而关联文件在子目录里时，从上层目录上传，否则 CLI 会找不到路径。

## 安全边界

- **终端拦截只防误操作。** 它拦下 Agent 用 shell 运行的发布、上线、回滚、重新部署和删除，引导去用 `vercel_operate`。脚本、别名或其他程序仍能绕过；修改域名、环境变量等命令不拦，由 Youth 自己的命令确认负责。
- **脱敏是模式匹配**，认不出所有密钥。
- **不可信内容**：日志、提交说明、分支名在工具结果里标明是数据；「交给 Agent」时日志每行以 `|` 开头，事件里的换行会先拆开。
- **试算与上传之间有时间差**：批准后不再重新试算，这段时间新增的文件也会上传。

## 本地预览

```bash
npx vite --config preview/vite.config.ts
# http://127.0.0.1:5201/?view=workspace&lang=zh&mode=dark
```

读取用你自己的 Vercel 登录；写操作在预览服务里拦下，不会发给 Vercel。参数：`view=workspace|project|card`、`lang`、`mode`、`width`、`cwd`，以及 `tab`、`project`、`deployment`、`section`。

## 已知限制

- 只支持本机文件夹，不支持 `ssh://` 远程项目。
- 没有 Git 时，Vercel 不会记录提交信息，部署只能显示来源。
- Windows 走宿主的跨平台启动，但还没有实机验证。
