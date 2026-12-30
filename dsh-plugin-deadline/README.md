# @local/dsh-plugin-deadline（截止日看板）

用创造模式制作的第一个 DSH 插件：四个工具，把作业截止日收进本机看板。

安装后在对话里说「帮我把 DSH 汇报 PPT 记到 12 月 20 日」，Agent 会调用 `deadline_add`；
问「最近有什么要交的」会调用 `deadline_list`，按剩余天数给出表格。

- 数据：`~/.dsh-deadline-board.json`
- 工具：`deadline_add` / `deadline_list` / `deadline_done` / `deadline_remove`
- 详细说明见 `docs/DETAIL.md`

安装方式：插件管理 → 从本地目录安装，或由 Agent 执行 `plugin_manager install_bundle`。
