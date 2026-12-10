# @elysium/daybreak-sentinel · 黎明之哨

> **ElyH 语境事件平台**：统一承接外部与内部事件，按会话订阅、排队并合并注入，同时提供定时器与事件规则引擎。
>
> **套件说明**：本插件是 [Elysium-Harness](https://github.com/TriSeTide/Elysium-Harness)（ElyH）套件的一部分；在父仓库 [TriSeTide/Elysium-Harness](https://github.com/TriSeTide/Elysium-Harness) 中配合整套 ElyH 插件使用效果最佳。

## 简介

Daybreak Sentinel（黎明之哨）是 ElyH 的语境事件平台，解决“外部/内部事件如何可靠、按会话隔离地进入模型上下文”的问题：

- **统一事件入口**：源插件（如 Hoarding-Calico、Ayla-Channel）注册事件种类并发布触发事件，本插件负责订阅、去重、TTL 与背压。
- **会话隔离与合并注入**：每个会话拥有独立的订阅、队列与注入日志；只在目标空闲时把多条事件合并为一次快照注入，绝不打断进行中的回合。
- **时间引擎**：支持一次/延时/RRULE/秒级/时区的定时器、定时预设与安静提醒（absence），自带调度器，不依赖原生 DSH Schedule。
- **事件规则引擎**：对内部 DSH 事件、时间、absence、HTTP 轮询与 webhook 做声明式组合（all/any/not/sequence），生成可订阅的 agent.script.<ruleId> 事件，并支持隔离脚本。
- **会话群组与看板**：全局会话群组集合（一个会话至多属于一个群组），ElyH 侧边栏提供宿主级只读群组看板，跨会话工具限定在当前会话群组内。

## 环境要求

- **DSH**：>= 0.2.2-rc.5 < 0.3.0（所有 peerDependency 对齐此发布线，使用精确 0.2.2-rc.5）
- **Node.js**：>= 24.9.0
- **浏览器端**：需要 dsh.client 声明的连接、语言与 UI 服务（DSH Web 外壳已内置）

## 安装

DSH 插件通过 profile 安装（把 <profile> 换成目标配置名，如 default / web）：

**1）从 npm（发布后）**

    dsh plugin --profile <profile> add @elysium/daybreak-sentinel@0.1.0

**2）从 GitHub**

    dsh plugin --profile <profile> add github:TriSeTide/dsh-daybreak-sentinel

**3）开发态本地（link 到已解耦的包目录，需绝对路径）**

    dsh plugin --profile <profile> add link:/absolute/path/to/dsh-daybreak-sentinel

安装后该 profile 的 bundles 会挂载本包 cordis.patch.yml 中的单条 bundle 行；卸载插件时请同时移除依赖与 bundle 行。

## 配置

bundle 行与关键配置（cordis.patch.yml 实际内容）：

    - insert:
        - id: elysia-daybreak-sentinel
          name: '@elysium/daybreak-sentinel'
          config:
            stateDir: !!js dshHomePath('daybreak-sentinel')

主要配置字段（均按需覆盖，括号内为默认值）：

| 字段 | 说明 |
|---|---|
| stateDir | 必填。存放状态文档的绝对目录；默认由 dshHomePath('daybreak-sentinel') 解析 |
| contextTtlMs | 未投递事件的默认存活上限（900000） |
| contextMaxBytes | 单条事件大小上限，字节（65536） |
| contextQueueDepth | 每会话保留的未投递事件数（64） |
| snapshotMaxEvents / snapshotMaxBytes | 单次合并快照的事件数 / 字节上限（16 / 8192） |
| batchMs / maxWaitMs | 首个活跃事件后的静默窗口 / 总推迟上限，毫秒（1200 / 5000） |
| tickMs | 定时器、absence 与时间规则的调度唤醒间隔（250） |
| maxTimersPerSession / maxPresets | 每会话定时器数 / 共享定时预设数（64 / 64） |
| maxAbsencesPerSession / maxRulesPerSession | 每会话安静提醒数 / 事件规则数（32 / 64） |
| ruleHttpAllowedHosts | HTTP 轮询允许的主机名；空数组表示拒绝全部 URL（[]） |
| ruleHttpTimeoutMs / ruleHttpMaxBytes | HTTP 轮询超时 / 响应上限（10000 / 65536） |

## 使用

**UI 入口（Web 外壳）**

- **ElyH 侧边栏「会话群组」**（order 31）：打开宿主级会话群组看板，含群组选择、创建/重命名/删除、增删成员，以及按成员分栏的只读活动流。
- **会话视图标签页**（仅当该会话已加入群组时显示）：事件（order 22）、定时（23）、日志（24），紧跟 工具/预设 之后。
- **会话头部**：群组追踪；**新会话 Hero**：群组选择器。

**主要页面**

- **事件**：事件种类订阅与参数，以及事件规则（含 HTTP 轮询与 webhook 配置）。
- **定时**：定时器、定时预设、安静提醒。
- **日志**：发布 / 排队 / 投递 / 消费 / 失败 / 丢弃 的注入日志。

**模型工具（9 个，中文名随插件注册）**

- timer_create —— 创建定时器
- absence_create —— 创建安静提醒
- event_rule_create —— 创建事件规则
- event_rule_test —— 测试事件规则
- session_create —— 创建会话
- session_list —— 列出会话群组成员
- session_send —— 发送会话消息
- context_list —— 查看定义列表
- context_cancel —— 取消一个定义

**事件层**

- 第 1 层：源插件注册 kind 并发布触发事件，支持多会话订阅。
- 第 2 层：本插件自定义规则/脚本，生成 agent.script.<ruleId> 事件。
- 第 3 层：本插件每会话时间事件（定时器/预设/absence），不可被订阅。

**典型操作步骤**

1. **建群组**：侧边栏「会话群组」→ 新建群组（只需名称）→ 添加成员（搜索多选；已在其他群组的会话会迁移）。
2. **订阅事件**：进入会话「事件」页，选择事件种类与参数（如来源会话、全部当前/未来会话），按需设置 TTL。
3. **设定时**：在「定时」页或调用 timer_create，选择一次/延时/RRULE/秒级/时区；也可使用定时预设，由其他会话采用为独立实例。
4. **建规则**：在「事件」页用 event_rule_create 组合内部事件/时间/absence/HTTP 轮询/webhook（all/any/not/sequence），先用 event_rule_test 试跑。
5. **看日志**：「日志」页核对 发布/排队/投递/消费/失败/丢弃。
6. **跨会话**：同一会话群组内用 session_list / session_send / session_create 协作；session_create 可选预设/工作区/标题等。

## 数据与权限

- **状态文件**：<stateDir>/daybreak-sentinel-state.json，保存订阅、队列、事件日志、定时器/预设/absence/规则与群组；写入采用临时文件 + rename 的原子替换。
- **密钥**：webhook 规则的 secret 仅以 SHA-256 哈希（webhookTokenHash）落盘，明文不保存；HTTP 轮询 URL 禁止内嵌用户名/密码。
- **网络与审批**：HTTP 轮询默认全禁（ruleHttpAllowedHosts 为空即拒绝全部，且拒绝重定向、限制响应大小）；webhook 是受认证的 daybreakSentinel/webhook Remote 方法，不是公开 HTTP 路由。
- **脚本边界**：事件脚本在 worker 线程运行，有堆上限与墙钟预算；Node vm 仅作语言沙箱，不是安全边界。
- **会话边界**：群组看板 API 不接受调用方 session id，是宿主级只读投影；跨会话事件与 session_send/session_create 限定在当前会话群组内；本插件不在会话上保留所有权或管理角色。
- **工具与会话**：模型工具必须在会话内调用；本插件无全局启用开关，也不注册健康面板。

## 开发

    pnpm install
    pnpm run typecheck
    pnpm test        # 233 个测试，21 个测试文件
    pnpm run build   # tsc，产出 lib（Host 半）
    pnpm run bundle  # tsdown，产出 lib/client.js（浏览器半）

开发环境需要 Node >= 24.9.0。构建脚本会先 tsc 生成 lib，再由 tsdown 打包浏览器端。

## English

English version: [README.en.md](./README.en.md)
