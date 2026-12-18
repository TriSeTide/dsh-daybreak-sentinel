# daybreak-sentinel · 黎明之哨

> **面向 DSH 的语境事件平台插件**：统一承接外部与内部事件，按会话订阅、排队并合并注入，内置时间引擎、事件规则引擎，以及会话群组与看板。

## 这个插件是什么

Daybreak Sentinel（黎明之哨）是一个可直接安装进任意 DSH profile 的独立插件。它把外部或内部产生的事件可靠地送进模型上下文，并额外提供定时能力与会话群组管理：事件按会话隔离，每个会话拥有独立的订阅、队列与注入日志；只在会话空闲时把多条事件合并成一次快照注入，不打断正在进行的回合；自带定时器与安静提醒调度、事件规则引擎、会话群组看板与 9 个模型工具。装进 profile 后，DSH Web 外壳即可展示对应界面，无需额外前端工程。

## 用途

适合需要在 DSH 中组织事件驱动上下文的用户与集成方：

1. **跨会话事件分发**：上游模块发布消息、告警或任务事件，按会话订阅并汇总进模型上下文，避免逐条注入造成上下文膨胀。
2. **定时与安静提醒**：需要一次、延时、周期（RRULE）、秒级或带时区的定时任务，以及在某个事件源长时间安静后自动唤醒，且不依赖操作系统 cron 或外部调度器。
3. **条件自动化**：当工具调用、回合开始/结束、任务注册、子代理开始/结束、时间、HTTP 轮询或 webhook 满足组合条件时，自动生成可订阅事件。
4. **多会话协作与巡检**：用会话群组组织多个会话，在一个宿主级看板里查看跨会话活动流并管理成员。
5. **单包集成**：Host 与浏览器端同包发布，作为一个 npm 依赖安装进任意 DSH profile。

## 优势

相对手写轮询、自建调度或自建前端，本插件提供：

1. **合并注入而非逐条注入**：一个空闲窗口内最多合并 16 条 / 8 KB 事件成一次快照（可配置），显著减少上下文占用和回合打断。
2. **持久、可恢复、有界**：订阅、队列、定时器、规则写入 JSON 状态文档（临时文件 + rename 原子替换）；默认 TTL 15 分钟、每会话队列 64 条，去重与背压内建。
3. **完整时间语义**：一次/延时/RRULE/秒级/时区 + absence 独立调度，不依赖 DSH 原生 Schedule；定时器各自持久 anchorAt，周期触发不漂移。
4. **声明式规则 + 隔离脚本**：all/any/not/sequence 组合多种触发器；脚本在 worker 线程执行并有堆上限与墙钟预算，单条规则失败不影响插件或其他规则。
5. **单包自带 UI 与工具**：3 个会话视图、会话群组看板与 9 个模型工具随包发布，安装即用，无需维护额外前端工程。

## 功能

### 上下文事件

- **事件种类登记**：调用方通过公开接口登记 kind（必填中文名 nameZh、描述、流量限制、订阅参数 schema），并发布事件。
- **每会话订阅**：订阅状态与参数按会话隔离；参数支持按会话/来源多选、全部当前会话、全部未来会话等。
- **持久队列**：按会话保存未投递事件，支持 TTL、去重、每会话深度上限与背压。
- **合并注入**：目标空闲时把多条事件合并为一次快照注入，绝不打断运行中的回合。
- **注入日志**：记录 发布 / 排队 / 投递 / 消费 / 失败 / 丢弃。
- **事件规则引擎**：对内建事件（session/event、tool/call、tool/result、turn/start、turn/end、job/registered、job/settled、subagent/start、subagent/end）以及时间、absence、HTTP 轮询、webhook 做声明式组合，生成可订阅的 agent.script.<ruleId> 事件；脚本隔离执行。

### 时间引擎

- **定时器**：一次（once）、延时（after）、RRULE、秒级（everySeconds）、带时区；每会话可拥有多个，触发只进入其所有者会话。
- **定时预设**：作为模板共享；其他会话采用后得到独立实例，编辑预设不影响已采用的定时器。
- **安静提醒（absence）**：监听全局 lastSeenByKind，长时间无事件后唤醒，不需要订阅。
- **可靠性**：每个定时器持久自己的 anchorAt，裸 RRULE 不漂移；RRULE 最小间隔 1 分钟；maxFires + autoDelete 支持“最后一条事件消费后再退休”。

### 会话群组与看板

- **全局群组集合**：一个会话至多属于一个群组；支持创建、重命名、删除群组与增删成员（已在其他群组的会话会迁移过来）。
- **宿主级只读看板**：按成员分栏，每列保留最近 100 条并提供向更早分页；跨列曲线展示数据流向；右侧抽屉展示单条明细。
- **入口**：DSH Web 侧边栏的「会话群组」、会话头部的群组追踪、新建会话页的群组选择器。
- **跨会话能力**：同一群组内可用 session_list / session_send / session_create 协作；看板 Remote API 不接受调用方 session id。

## 环境要求

- **DSH**：^0.3.0-rc.3（所有 peerDependency 对齐此发布线，使用精确 0.3.0-rc.3）
- **Node.js**：^24.22.3 || >=26.13.1
- **浏览器端**：需要 DSH Web 外壳提供的连接、语言与 UI 服务（dsh.client 已声明）

## 安装

DSH 插件通过 profile 安装（把 <profile> 换成目标配置名，如 default / web）：

**1）从 GitHub**

    dsh plugin --profile <profile> add github:TriSeTide/dsh-daybreak-sentinel

**2）从 npm**

    dsh plugin --profile <profile> add @trisetide/daybreak-sentinel@0.1.3

**3）开发态本地（link 到已解耦的包目录，需绝对路径）**

    dsh plugin --profile <profile> add link:/absolute/path/to/dsh-daybreak-sentinel

安装后该 profile 的 bundles 会挂载本包 cordis.patch.yml 中的单条 bundle 行；卸载插件时请同时移除依赖与 bundle 行。

## 配置

bundle 行与关键配置（cordis.patch.yml 实际内容）：

    - insert:
        - id: elysia-daybreak-sentinel
          name: '@trisetide/daybreak-sentinel'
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

**UI 入口（DSH Web 外壳）**

- **DSH Web 侧边栏「会话群组」**（order 31）：打开宿主级会话群组看板，含群组选择、创建/重命名/删除、增删成员，以及按成员分栏的只读活动流。
- **短箭头**：任一端滚出列视口时，在可见一端显示方向箭头；点击箭头会把该连线的全部关联条目滚回各自的会话列。
- **会话视图标签页**（仅当该会话已加入群组时显示）：事件（order 22）、定时（23）、日志（24）。
- **会话头部**：群组追踪；**新建会话页**：群组选择器。

**主要页面**

- **事件**：事件种类订阅与参数，以及事件规则（含 HTTP 轮询与 webhook 配置）。
- **定时**：定时器、定时预设、安静提醒。
- **日志**：发布 / 排队 / 投递 / 消费 / 失败 / 丢弃 的注入日志。

**模型工具（9 个）**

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

- 第 1 层：上层模块登记事件种类并发布触发事件，支持多会话订阅。
- 第 2 层：本插件事件规则生成 agent.script.<ruleId> 事件。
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

开发环境需要 Node ^24.22.3 || >=26.13.1。构建脚本会先 tsc 生成 lib，再由 tsdown 打包浏览器端。

## English

[English README →](./README.en.md)

## License

MIT
