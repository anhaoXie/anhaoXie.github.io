export const SITE = {
  name: '谢安豪',
  latinName: 'anhaoXie',
  title: '谢安豪 · 工程手记',
  description:
    '谢安豪的个人技术站：记录本地优先 AI 应用、Python 后端与受限条件下的工程实践。能跑什么、怎么证明、哪里还没做到，都写在这里。',
  // Temporary production origin; switch back to https://anhaoxie.com with astro.config.mjs after DNS.
  url: 'https://anhaoXie.github.io',
  author: '谢安豪',
  email: 'wde23@foxmail.com',
  github: 'https://github.com/anhaoXie',
  repo: 'https://github.com/anhaoXie/anhaoXie.github.io',
  locale: 'zh-CN',
  timezone: 'Asia/Shanghai',
  availability: '寻找 2027 寒假实习 · Python 后端 / AI 应用开发 · 广州优先',
} as const;

export const NAV = [
  { href: '/', label: '首页' },
  { href: '/#work', label: '项目' },
  { href: '/blog/', label: '写作' },
  { href: '/about/', label: '关于' },
] as const;
