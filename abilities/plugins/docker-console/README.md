# Docker

See every container on this computer, find out why one broke, and let the agent run Docker within limits you set.

- **Overview:** CPU, memory and the containers that need attention.
- **Containers:** searchable logs, usage, processes and configuration.
- **Topology:** how containers, networks, volumes and ports connect. Drag to rearrange, point at one to see what it is connected to.
- **Storage:** what is using disk space, and what is safe to clean up. Named volumes are never part of one-click cleanup.
- **Agent:** choose whether the agent may only look, asks every time, or handles routine actions itself. Deletions always ask.
- **On-call:** a notification when a container crashes, runs out of memory or fails its health check.

You need Youth 0.6.68 or later and a running Docker: Docker Desktop, OrbStack, Colima or Docker Engine.

- On-call only works while Youth is open. Automatic diagnosis is off by default and uses your model quota.
- Container details and logs the agent reads are sent to the model you use. Common secrets are hidden first, but not every one can be recognized.

This plugin is made by the Youth team, not by Docker.

---

看清这台电脑上的每个容器，查出它为什么出问题，并在你划定的范围内让 Agent 操作 Docker。

- **总览**：CPU、内存，以及需要处理的容器。
- **容器**：可搜索的日志、用量、进程和配置。
- **拓扑**：容器、网络、卷和端口怎么连在一起。可以拖动调整位置，指向一个容器就能看到它连着谁。
- **存储**：磁盘空间被谁占了，哪些可以放心清理。具名卷不会进入一键清理。
- **Agent**：选择让 Agent 只看不动、每次问你，还是自动处理日常操作。删除每次都会问。
- **值班**：容器崩溃、内存不足或健康检查失败时通知你。

需要 Youth 0.6.68 或更高版本，以及正在运行的 Docker：Docker Desktop、OrbStack、Colima 或 Docker Engine 都可以。

- 值班只在 Youth 打开时工作。自动诊断默认关闭，开启后会用你的模型额度。
- Agent 读到的容器信息和日志会发给你使用的模型。常见的密钥会先遮住，但无法保证全部认出。

本插件由 Youth 团队制作，不是 Docker 官方出品。

## Develop / 开发

```bash
npm install
npm test
npm run build
npm run install:vetta
```

How it is built, and what must not change / 结构与安全边界: [docs/architecture.md](docs/architecture.md)
