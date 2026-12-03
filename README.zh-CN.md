# ± Hunklight

**把 Git diff 变成一个可离线打开、能随手带走的代码审查页面。**

[在线体验](https://Jiaqi-Xu-David.github.io/hunklight/) · [下载](https://github.com/Jiaqi-Xu-David/hunklight/releases) · [English](README.md)

代码改完了，审查还没开始。Hunklight 将补丁、文件改动地图、审查进度和笔记放进同一个 HTML 文件。你可以自己看、发给同事，或者将意见导出为 Markdown，交给 Codex / Claude Code 继续修改。

不需要账号、后端或 API Key，运行时没有第三方依赖，MIT 开源。

[![Hunklight 实际界面：文件改动地图、代码差异、审查进度与逐文件笔记](docs/preview.jpg)](https://jiaqi-xu-david.github.io/hunklight/)

## 快速开始

**直接用浏览器：**打开在线体验，点击 **Open your diff** 粘贴补丁，或者拖入 `.diff` / `.patch` 文件。点击 **Save review .html**，将补丁、笔记和审查进度一起保存。保存后的文件可以离线打开。

**从一开始就离线使用：**[下载 hunklight.html](https://github.com/Jiaqi-Xu-David/hunklight/releases/latest/download/hunklight.html)，用浏览器打开，再导入补丁，无需安装。

**命令行：**需要 Node.js 20 或更新版本。

```sh
npm install -g github:Jiaqi-Xu-David/hunklight
git diff --no-color | hunklight
```

打开生成的 `review.html` 即可。项目目前没有发布到 npm，请使用上面的 GitHub 安装方式，不要使用 `npx hunklight`。

也可以克隆后直接运行，不用安装依赖：

```sh
git clone https://github.com/Jiaqi-Xu-David/hunklight.git
cd hunklight
node bin/hunklight.mjs --demo -o sample.html
```

## 能做什么

| 功能 | 用途 |
| --- | --- |
| 按改动行数显示文件地图 | 快速找到改动集中的文件 |
| 单栏 / 双栏 diff | 按习惯阅读增删内容 |
| 搜索路径和代码 | 筛选文件并高亮匹配内容 |
| 隐藏生成文件 | 暂时收起常见 lockfile、打包产物等 |
| 已审标记与进度 | 记住看到了哪里，只显示未审文件 |
| 逐文件笔记 | 给同事或 AI 编程工具留下具体意见 |
| 单文件 HTML 导出 | 一并带走源码 diff、笔记和进度 |
| Markdown / JSON 导出 | 整理审查意见或接入自己的工具 |

快捷键：`J` / `K` 切换文件，`R` 标记已审，`/` 搜索，`?` 显示帮助。

## 常用命令

```sh
# 已暂存的改动
git diff --cached --no-color | hunklight -o staged.html

# 当前分支相对 main 分叉点的改动
git diff main...HEAD --no-color | hunklight --title "功能审查"

# 单个非合并提交
git show --format= --no-color HEAD | hunklight -o commit.html

# 已有补丁文件
hunklight changes.patch -o changes.html

# 输出解析结果
git diff --no-color | hunklight --format json -o -
```

默认不会覆盖已有输出；需要覆盖时加 `--force`。工具不会执行 Git 命令，也不会应用补丁。

## 数据与限制

- 查看器不上传代码，不发送统计信息，也不加载外部字体。访问在线演示本身仍会连接托管服务，点击 GitHub 链接会打开 GitHub。
- 源码与笔记只存在当前标签页内存中，不会自动保存在浏览器里。关闭前请保存 HTML。
- **导出的 HTML 包含完整输入补丁和笔记。**隐藏文件只是界面筛选，不会从导出文件删除其内容。请按源码本身的权限范围分享。
- 安全相关标签只根据文件名提示阅读重点，并不检查漏洞；已审标记也不代表自动验证通过。
- 支持标准 unified diff、新增、删除、重命名、复制、权限变化、中文路径和末行无换行标记。二进制文件仅显示变更信息。
- 单次限制 8 MiB / 120,000 行。单个文件先显示 1,500 行，可继续加载。地图最多显示 60 个筛选后的文件，侧栏仍列出全部匹配文件。
- 不支持 combined merge diff、word diff 或 raw Git 输出。双栏按相邻增删块的位置配对，不做语义匹配，也没有语法高亮。不完整补丁会显示警告。

## 开发

```sh
npm test
npm run build
npm run dev
```

不用先运行 `npm install`。构建结果是 `dist/index.html`，可以放在任意静态服务器上。

欢迎提交去除隐私内容的异常补丁、无障碍改进和导出体验改进。如果这个工具让你看代码方便了一点，欢迎点颗 Star。

[MIT 许可证](LICENSE) © Jiaqi Xu。
