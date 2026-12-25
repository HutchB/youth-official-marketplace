/**
 * 每个测试文件跑之前先预热懒加载的 Markdown 栈。
 *
 * `MarkdownBody` 用 `lazy()` 拆出 `react-markdown` + `rehype-raw` + `rehype-sanitize`
 * + `remark-gfm`，首次 import 在这一整套解析器上要 1.5s 以上。详情对话框那条断言用的是
 * Testing Library 的默认 1s 等待，于是它偶发超时——不是功能坏了，是预热没算进测试预算。
 * 在这里先 import 一次，测试里的 `lazy()` 就命中已经解析好的模块。
 */
import "../shared/components/markdown-renderer";
