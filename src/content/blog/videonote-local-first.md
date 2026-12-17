---
title: "VideoNote：本地优先的 AI 视频学习工作台，后端为什么用 FastAPI + SQLite + SSE"
description: "拆开 VideoNote 的本地后端：FastAPI、SQLite 与 SSE 如何接起一条单线程 AI 管线；在没有云端 API Key 时哪些能力仍然成立，以及那个 97% 到底应该怎样读。"
pubDate: 2026-12-17T10:00:00+08:00
tags: ["VideoNote", "FastAPI", "SQLite", "SSE", "本地优先", "发音评分"]
featured: true
draft: false
ogImage: "/og/videonote.png"
project: "VideoNote"
projectStatus: "本地工作台 · 无公网 Demo"
role: "独立开发"
evidence:
  - label: "实现范围"
    value: "独立完成本地工作台与其 Python 后端"
  - label: "技术栈"
    value: "FastAPI · SQLite · SSE · Whisper · wav2vec2"
  - label: "运行状态"
    value: "本机运行，无公网 Demo；模型需先下载"
  - label: "源码"
    value: "github.com/anhaoXie/videonote"
    href: "https://github.com/anhaoXie/videonote"
---

VideoNote 是一个本地优先的视频学习工作台：丢进本地视频或链接，得到转写、字幕、摘要、跟读句库和发音反馈。它不是一个模型名称的拼盘。对后端来说，真正要回答的是几个朴素的问题：**没有云端 API Key 时，哪些能力仍然成立？一条要跑几分钟的 AI 管线，怎样把进度送到浏览器？服务重启后，哪些状态还在？**

这篇复盘拆开 VideoNote 当前的 `main`（包版本仍写着 `0.4.1`，之后还有一批未发版提交），讲清 FastAPI、SQLite、SSE 和两层发音评分在系统里的位置。为了发布，我给仓库做了一次只读复核：结果 README 里最亮眼的两个数字都需要改写——**97% 的口径比字面窄，文档记录的 0.38 RTF 在这次复核里没有复现。**

<figure>
  <img src="/images/videonote/words-workbench.png" width="1144" height="900" alt="VideoNote 本地工作台的主界面截图，展示单词最小对立对训练、音标对比和发音练习入口。" decoding="async">
  <figcaption>界面实拍：单词最小对立对训练。原截图来自仓库 docs/screenshots/05-words.png（v0.4.0 时期），这里裁掉了带其他本地项目名称的侧栏，只保留自检样本的主工作区。它仅说明界面存在过，不是本次复跑截图，也不是效果数据。</figcaption>
</figure>

## 先把“本地优先”说准确

“本地优先”不等于每个字节都不出电脑。模型权重第一次要从 Hugging Face 等来源下载，用户也可以主动配置云端模型；它的准确含义是：**默认路径在本地成立，云端能力是可选项，而不是启动的前提。**

在模型已经就绪、没有配置任何云端 API Key 的情况下，仓库的默认路由与降级规则可以概括成下面这张表。

| 能力 | 无云端 Key 时的行为 | 需要付的代价 |
| --- | --- | --- |
| 语音识别与字幕 | 默认 `local`，走本地 faster-whisper；默认 `small`、CPU `int8` | 首次下载模型；CPU 推理比云端慢 |
| 词级发音评分 | 默认配置下，把录音再交给同一个本地 Whisper，按识别结果与逐词对齐评分 | 回环复用当前 ASR Provider；若手动改成云端 ASR，录音会离开本机，也不再“纯本地” |
| 音素级诊断 | 本地 wav2vec2 音素模型 + 强制对齐 + GOP；音素模块不可用时词级仍可工作 | 模型约 1.2 GB；只对少量可疑词推理 |
| 摘要与笔记 | 大模型不可用或没配 Key 时退回本地抽取式摘要 | 退化为高频词与模板化信息，不是同等质量的语义总结 |
| 翻译、画面描述 | 需要大模型的路径不伪装成可用，会失败或跳过 | 想获得这些功能，要显式接入外部 Provider |

这套路由的好处很直接：在依赖和本地模型都就绪后，不必先办云账号、充余额，也能完成转写、字幕与口语练习这条核心链路。代价也同样明确：**能力表不是“全都能离线”，而是“哪些能本地做、哪些会降级、哪些必须外接”。** 而且它并非开箱即用：首次要联网下载模型，`requirements.txt` 也没有把 `torch`、`speechbrain` 等可选模型依赖列全，换新机器仍要按功能补环境。把这张表说清，比写一句“100% 本地”更有用。

## 一个进程里，后端到底分了几层

VideoNote 没有上 Redis、Celery，也没有为每个模型起一个微服务。它把复杂度压进一个 Python 进程：**FastAPI 提供本机 HTTP 与静态前端，SQLite 记任务和产出，一个后台 Worker 顺序执行 AI 管线。**

应用启动时做四件事：初始化数据库、把上次崩溃残留的 `running` 任务标成失败、清理失去项目的孤儿数据、启动单线程 Worker。API 与静态资源来自同一个 FastAPI 应用；默认监听 `127.0.0.1:8756`，CORS 也只接受 `127.0.0.1` 或 `localhost` 的来源。这决定了它的身份：**本机工具，不是默认暴露到公网的多用户服务。**

SQLite 在这里不是“顺手存一下”，而是系统状态的中心。数据库有 11 张表，覆盖项目、逐句时间轴、任务与日志，也保存句库、评分、复习调度和练习流水。任务领取靠 `jobs` 表里的 `queued → running → done / failed / canceled` 状态推进；Worker 用进程内锁保护“取下一个排队任务”的动作，FIFO 顺序执行。为什么是单线程？因为本地 Whisper 这类负载本来就会吃满 CPU，同时跑多个大任务只会互相拖慢。

阶段之间的契约是产物（artifact）。每个 Stage 声明自己需要什么、产出什么，结果按 `(project_id, key)` 持久化；已有产物可以跳过，模型或选项变化时也可以只重跑受影响的阶段。正因为有这层账本，“换摘要模型重跑笔记，不必重新转写整段视频”才成立。这是比“接口能返回结果”更重要的后端设计。

<figure class="wide">
  <a href="/diagrams/videonote-architecture.svg" target="_blank" rel="noopener" aria-label="在新标签页打开架构图原图">
    <img src="/diagrams/videonote-architecture.svg" width="1200" height="700" alt="VideoNote 本地后端架构图：本地 Web 界面通过 FastAPI 访问项目、任务与 SSE；单线程 Worker 驱动管线、SQLite 与本地文件；Whisper、wav2vec2 等本地模型位于无 API Key 路径，外部 LLM、ASR 与 VLM 是可选分支。" decoding="async">
  </a>
  <figcaption>图 1　VideoNote 的本地优先架构。实线是无需云端 Key 即可成立的本地路径；虚线是用户显式配置后才启用的外部 Provider。依据仓库 docs/ARCHITECTURE.md 与源码绘制。<a href="/diagrams/videonote-architecture.svg" target="_blank" rel="noopener">打开矢量原图</a>。</figcaption>
</figure>

把设计放进限制里看，取舍就很清楚。它换来了很低的运行门槛：一个进程、一个数据目录、一套本地依赖。它也接受了单机系统的边界：**一个慢任务会阻塞后面的任务；崩溃后残留的运行中任务被标为失败，而不是自动断点续跑；没有多实例 Worker、租约或跨机排队。** 数据库同样带着早期项目的简化：没有 `schema_version` 或迁移框架，结构演进依赖建表语句和手写变更。对个人本地工具，这些代价是合算的；把它直接称作生产级任务平台就不诚实了。

## SSE 负责让进度动起来，SQLite 负责记住发生了什么

AI 处理不是毫秒级请求。转写可能跑几十秒到几分钟，浏览器不能干等一个 HTTP 响应。VideoNote 用 SSE 把后台事件推给前端，但有一个容易忽略的分工：**SSE 只是瞬时通知，可信状态仍在 SQLite。**

后端用 FastAPI 的 `StreamingResponse` 返回 `text/event-stream`。每个连接先拿到一个独立的订阅队列，生成器先发 `retry: 3000`，随后每 0.35 秒检查一次队列；有事件就写一条 `data: {...}`，15 秒没有消息就发一行注释心跳 `: ping`，断开时在 `finally` 中退订。实现不长，真正决定语义的是几个细节：

```python
@router.get("/events")
async def sse(request: Request):
    """SSE 实时进度。前端用 EventSource 订阅，进度条就动起来了。"""
    q = events.subscribe()

    async def gen():
        try:
            yield "retry: 3000\n\n"
            last_beat = time.time()
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = q.get_nowait()
                except Exception:
                    payload = None
                if payload is None:
                    await asyncio.sleep(0.35)
                    if time.time() - last_beat > 15:
                        last_beat = time.time()
                        yield ": ping\n\n"
                    continue
                last_beat = time.time()
                yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"
        finally:
            events.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no",
                                      "Connection": "keep-alive"})
```

以上是 [`videonote/api/routes_system.py`](https://github.com/anhaoXie/videonote/blob/main/videonote/api/routes_system.py) 中 `/api/events` 的实际实现（注释略作压缩）。它说明了三件事。

第一，事件是**无名的 SSE message**，消息类型写在 JSON 的 `type` 字段里：`progress`、`log` 或 `job`。问题不在“有没有用事件名”，而在下一层。

第二，发布端 `events.publish()` 对每个订阅者用 `q.put_nowait(event)`；队列满时捕获 `queue.Full` 后直接 `pass`。订阅队列上限是 1000 条，断线期间的事件不会补发，协议里也没有 `id` 字段或 `Last-Event-ID` 恢复。换言之，**SSE 在这里是尽力而为的进度提示，不是可靠消息总线。**

第三，前端没有把 SSE 当唯一真相。浏览器用 `EventSource('/api/events')` 连接；收到 `progress` 后更新进度条，并把当前项目详情的刷新节流到约 1.2 秒一次；收到 `job` 的终态后重新拉取项目、任务与产出。这样即使中间丢了几条进度，最终界面仍能从 SQLite 收敛。不过它也不是无缝的：如果终态 `job` 事件恰好在队列满时被丢掉，代码没有补发机制，实时界面可能要等用户重新选择项目或刷新页面才恢复；后台任务本身仍由 SQLite 中的任务状态决定。

所以 SSE 和 SQLite 的关系不是二选一，而是：**把可重连、可回放的保证放在持久层，把低延迟的体验放在流上。** 对本地单人、单 Worker，这个选择足够；要支持多实例、多用户或强实时，就得补事件 ID、可重放日志、背压策略，甚至换一套发布订阅设施。

## 发音反馈不是一次模型调用，而是两层证据

VideoNote 的发音反馈经常被误读成“模型给我打了一个分”。实际上，它先做的是**可解释的两层诊断**。

第一层是词级，核心在 `core/scoring.py`。把用户的跟读录音再交给同一个 Whisper，看它“听成了哪些词”，再用 `difflib.SequenceMatcher` 与原句做逐词对齐，产生 `ok / wrong / missing / extra` 以及用户在录音里的起止时间。三个维度分别是准确 `matched / max(原词数, 识别词数)`、完整 `matched / 原词数`，以及流利度：后者比较用户与原句时长，并对词间超过 1.1 秒的长停顿扣分。

总分是一个公开的启发式加权，不是经过心理测量学校准的能力分数：

> **100 ×（0.60 × accuracy + 0.25 × fluency + 0.15 × completeness）**

这套分数能告诉学习者“哪个词可能没被听出来”，但它依赖 ASR。带口音的发音如果被 Whisper 识别成了另一个词，词级分数就会下降，哪怕声学上并没有那么糟。所以它只能作为练习反馈的起点，不能当作发音医学诊断或标准化考试分数。

这里还有一个隐私边界：评分路由复用当前的 ASR Provider。默认 `local` 时录音确实留在本机；但把 `VN_ASR_PROVIDER` 改成 `cloud`，或在 `auto` 模式配置云端 Key 后，录音就可能上传，而且云端返回的段落未必带词级时间戳，会连带影响后续对齐。**“本地优先”是默认配置的性质，不是任何配置下都自动成立的保证。**

第二层才进入音素模型。如果整句都给 wav2vec2，CPU 代价太高；所以 `phoneme_suspects()` 只挑两类词：**对齐状态为 `wrong`，或者虽然 `ok` 但 Whisper 给出的词置信度 `< 0.6`**，默认最多 8 个。每个可疑词按用户在录音里的 `start/end` 切出来，交给本地 `facebook/wav2vec2-lv-60-espeak-cv-ft`（仓库记录约 1.2 GB），由 espeak-ng 以同一套 IPA 符号给出目标音素，再用自写的 2N+1 状态 Viterbi 做 CTC 强制对齐。核心的 GOP 计算只有几行：

```python
seg = prob[s_frames]
tgt = seg[:, pid]
best = seg.max(-1)
gop_nats = float(np.mean(np.log(np.clip(tgt, 1e-9, 1)) - np.log(np.clip(best, 1e-9, 1))))
gop = gop_nats / math.log(10.0)
```

它取的是该音素所占帧内：**目标音素后验概率与每帧最强类别（含 blank）概率之比的对数**，再对帧取平均、换成 log10。越接近 0，说明模型越倾向听到目标音；负得越多，说明竞争类别越强。代码再把 `100 + gop × 42` 截断到 0–100，只是便于展示的映射，不应被理解为“发音准确率 83%”。另外还有静音护栏、`ok / weak / sub / del / unclear` 的区分和记号等价规则，目的都是避免把“模型没听清”武断地说成“你读错了”。

## 97% 和 RTF 0.38：一次只读复核，把两个数字分开

README 与 `HANDOFF.md` 记录了同一次自检：**JFK 演讲片段，真人语音 10.8 秒、68 个音素，报告的“识别准确率”为 97.1%，推理 4.0 秒，纯 CPU，RTF 0.38。** 整理这篇文章时，我没有直接照抄，而是按仓库原调用路径做了一次只读复跑：不读取本机 `.env`、使用仓库默认配置与已有本地模型。结果一项能解释清楚，另一项没有复现。

| 文档里的说法 | 复核看到了什么 | 应该怎样读 |
| --- | --- | --- |
| 97.1% 识别准确率 | 68 个**期望**音素中：`ok=60`、`weak=6`、`del=1`、`sub=1`。`accuracy=(ok+weak)/total`，即 `(60+6)/68=97.1%`；`strict_accuracy=ok/total`，只有 `60/68=88.2%` | 97.1% 是包含“含糊”的宽松口径，说“97% 的音素都读对了”并不准确；明确判为漏读或替换的是 2 个 |
| JFK 单样本 | `tools/test_phonemes.py` 把 JFK 的参考音频直接当作“用户完美跟读”，送入 `assess_audio()` | 这是参考音频的音素对齐自评，不经过 `/score`、ASR 回环或可疑词筛选；不是人类学习者测试，更不是发音评分产品的准确率 |
| 推理 4.0 秒，RTF 0.38 | 同一型号 CPU（i5-13420H、15.7 GB，Python 3.12.6，模型已加载的暖态）上多次推理为 **9.47–15.06 秒，RTF 0.88–1.40**；模型冷加载还要另外约 13–51 秒 | 复核使用的是默认 8 线程及对照的其他线程数；原测的线程、负载、是否含加载无从考证。只能把 4.0 秒 / 0.38 记为“作者文档中的旧记录，本次未复现”，不能当当前性能承诺 |

先把 97.1% 说透。`phonemes.py` 的返回结果同时给出 `accuracy`、`strict_accuracy` 和 `problems`，但 README 只摘了最宽的那个。`weak` 表示音频里存在这个音但其后验偏低，并不等于读对；把它算进“识别出来”的比例，适合回答“有多少音素没有被明确判错”，不适合回答“有多少音素发得正确”。更关键的是，脚本连用户评分入口都没有走：它拿的是干净的原声，直接和原声自己的转写文本做对齐。**它验证的是音素模型与强制对齐能跑通、在参考语音上给出合理状态，而不是能正确纠正真实学习者的发音。**

RTF 也要按同一标准处理。文档说 4.0 秒、RTF 0.38；本次在同一 CPU 型号、模型已加载的暖态下反复测，最好的一次也是 9.47 秒，最慢 15.06 秒，冷进程首次推理 13.04 秒且加载模型又花了 51.15 秒。原测没有留下原始日志，不能据此断言旧记录造假；但也正因没有日志，它现在只能算未复核的历史记录。对使用者更诚实的说法是：**在这台机器上，音素推理大约是实时的 0.9–1.4 倍耗时，冷启动更慢；它适合按需分析少量可疑词，不能宣称轻量、即时或普遍低于实时。** 这也是我把首页项目卡里的“CPU RTF 0.38”拿掉，改成两种准确率口径的原因。

## 它哪里停下，以及这为什么重要

VideoNote 至今是一个本地工作台，没有公网 Demo，也没有独立维护的线上后端。这不是把“没部署”包装成优点，而是当前事实。它在本地已经打通了真实链路：一个单进程后端把模型、流式进度、SQLite 状态、两层评分和一个可操作的界面接了起来；同时，它明确停在几道边界前。

- **运行边界：** 需要 Python 环境、本地模型和首次下载；不是零依赖，也不是打开网页就能用。
- **质量边界：** ASR 的转写错误会传进词级评分，音素层只看少量可疑词；GOP 是诊断信号，不是经过校准的分数。当前没有真实学习者语料上的系统评测。
- **服务边界：** 默认只监听本机、单 Worker 顺序消费；没有多租户隔离、资源配额、横向扩展或公网安全加固。SSE 断线不补发，崩溃任务不自动续跑。

如果要把它做成公开的多用户服务，我会先补的不是更多模型，而是这些后端基本功：上传校验与隔离、鉴权与配额、可重试的持久任务队列、带事件 ID 的恢复机制、对象存储与可观测性。每一条都超出了当前版本，也不该用博客里的漂亮话假装已经有。

回到标题里那个问题：为什么是 FastAPI + SQLite + SSE？因为**本地优先的第一约束不是吞吐量，而是让系统在单机上也能被完整地运行、解释和检查。** FastAPI 提供本机接口，SQLite 承担状态账本，SSE 只做瞬时反馈，单线程 Worker 让模型推理与队列语义保持简单。这是一套有明确适用范围的架构。知道它在哪里成立、在哪里必须重做，比给它贴上“AI 全栈”的标签更有价值。
