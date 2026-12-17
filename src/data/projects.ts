export type Project = {
  id: string;
  name: string;
  kind: string;
  role: string;
  status: 'live' | 'local' | 'repro' | 'team';
  statusLabel: string;
  stack: string;
  summary: string;
  evidence: string[];
  boundary: string;
  links: { label: string; href: string; external?: boolean }[];
  article?: { title: string; href: string };
  accent: 'cobalt' | 'ink' | 'orange' | 'teal';
};

export const PROJECTS: Project[] = [
  {
    id: 'videonote',
    name: 'VideoNote',
    kind: '本地优先的 AI 视频学习工作台',
    role: '独立开发',
    status: 'local',
    statusLabel: '本地运行',
    stack: 'Python · FastAPI · SQLite · SSE · Whisper · wav2vec2',
    summary:
      '把视频学习拆成一条本地可以跑通的链路：转写、字幕、摘要、跟读与发音评分。ASR、说话人分离和发音评分不依赖云端 API Key。',
    evidence: [
      'FastAPI 本地服务 + SQLite 持久化 + SSE 实时进度',
      '词级 Whisper 对齐，可疑词再进入 wav2vec2 音素评分',
      'JFK 单样本复核：68 个目标音素，宽松口径 97.1%（含 weak）／严格 88.2%',
    ],
    boundary:
      '本地工作台，没有公网 Demo。97.1% 是参考音频自评的宽松口径，不是学习者发音准确率；文档记录的 RTF 0.38 在本次同一 CPU 型号复核中未复现（暖态 0.88–1.40）。摘要、翻译与画面描述为可选或降级。',
    links: [
      { label: 'GitHub 源码', href: 'https://github.com/anhaoXie/videonote', external: true },
      { label: '阅读复盘', href: '/blog/videonote-local-first/' },
    ],
    article: {
      title: 'VideoNote：本地优先的 AI 视频学习工作台，后端为什么用 FastAPI + SQLite + SSE',
      href: '/blog/videonote-local-first/',
    },
    accent: 'cobalt',
  },
  {
    id: '3dgs',
    name: '3DGS-CPU',
    kind: '没有 NVIDIA GPU 的 3D Gaussian Splatting 复现',
    role: '独立复现',
    status: 'repro',
    statusLabel: '复现 · 非新算法',
    stack: 'Python · PyTorch · CPU rasterizer · distCUDA2',
    summary:
      '在没有 NVIDIA GPU 的 Windows 机器上，用纯 PyTorch 重写 CPU 可微光栅器和 distCUDA2，让官方脚本零修改运行。',
    evidence: [
      'Test PSNR 15.40 dB · SSIM 0.567 · LPIPS 0.399',
      '论文报告 PSNR 23.14 dB；我的复现结果低于论文',
      '官方 train.py / render.py / metrics.py 保持未修改',
    ],
    boundary:
      '这是复现与工程移植，不是新算法，也没有达到论文指标。两列数字的完整设置与差距原因仍需在复盘中逐项说明。',
    links: [{ label: 'GitHub 源码', href: 'https://github.com/anhaoXie/3dgs-cpu-port', external: true }],
    accent: 'ink',
  },
  {
    id: 'visa',
    name: 'Visa Photo Crop',
    kind: '已经上线的纯前端签证照工具',
    role: '独立开发',
    status: 'live',
    statusLabel: '已上线',
    stack: 'Next.js 16 · React 19 · TypeScript · Canvas · ONNX',
    summary:
      '在浏览器里裁剪美签、申根与中国规格签证照；不注册、不上传服务器。背景移除由浏览器内 ONNX 模型完成，目前仍标为 beta。',
    evidence: [
      '线上可访问：visa.anhaoxie.com',
      '纯前端 Canvas 裁剪；10 个 node:test 通过',
      '浏览器内 ONNX 背景移除 · beta',
    ],
    boundary: '10 个测试只覆盖对应逻辑，不代表所有照片与浏览器都无问题；背景移除是 beta，不能当作证件签发保证。',
    links: [
      { label: '线上体验', href: 'https://visa.anhaoxie.com', external: true },
      { label: 'GitHub 源码', href: 'https://github.com/anhaoXie/visa-photo-tool', external: true },
    ],
    accent: 'orange',
  },
  {
    id: 'planttrace',
    name: 'PlantTrace 株迹可循',
    kind: '9 人团队 · 多硬件与演示系统联调',
    role: '项目负责人',
    status: 'team',
    statusLabel: '团队项目',
    stack: 'K230 YOLO11n · STM32 · ESP32-C3 · Python / JS',
    summary:
      '负责总体方案、技术路线、系统集成与整机联调；组织 K230 YOLO11n、STM32、ESP32-C3 与 Python/JS 演示系统联调，完成外场演示与增城种植园踏勘。',
    evidence: [
      '9 人团队，项目负责人',
      '端侧视觉、控制硬件与演示系统跨边界集成',
      '外场演示 · 增城种植园实地踏勘',
    ],
    boundary: '项目代码由团队共同完成，不是我一个人的作品。涉及模型训练、算法与各硬件模块的具体贡献，会在复盘中用边界图标明。',
    links: [{ label: 'GitHub 仓库', href: 'https://github.com/anhaoXie/zhuji-kexun', external: true }],
    accent: 'teal',
  },
];

export const UPCOMING = [
  {
    title: '没有 NVIDIA GPU，我用纯 PyTorch 重写了 3DGS 的 CPU 可微光栅器',
    note: '复现条件 · 数值差距 · 官方脚本零修改',
  },
  {
    title: 'Visa Photo Crop 上线复盘：规格、Canvas 与浏览器端 ONNX',
    note: '交付路径 · 测试覆盖 · beta 边界',
  },
  {
    title: 'wav2vec2 CTC + GOP：发音评分如何实现，97% 又不能说明什么',
    note: '音素对齐 · 后验概率 · 单样本口径',
  },
  {
    title: '9 人团队、三类硬件、一次外场演示：PlantTrace 的系统集成',
    note: '贡献边界 · 接口联调 · 现场验证',
  },
] as const;
