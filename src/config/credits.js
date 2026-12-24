// 「关于」制作名单，按 groups 的顺序播放。复制一组即可添加职能。
// 两种语言相同的名字直接写字符串。需要翻译的内容用 { zh, en }。
// 每个名字单独一行。detail 是该组下方可选的小字，dedication 是片尾寄语。
// 修改后运行 make build 更新离线版，make build-site 更新站点构建产物。
export const CREATOR = 'cpan42';

export const CREDITS = {
  groups: [
    {
      role: { zh: '原著', en: 'Original novel' },
      names: [{ zh: '刘慈欣', en: 'Liu Cixin' }],
      detail: { zh: '《三体Ⅱ：黑暗森林》', en: 'The Dark Forest' },
    },
    {
      role: { zh: '出品人', en: 'Producer' },
      names: [CREATOR],
    },
    {
      role: { zh: '创意与游戏设计', en: 'Creative & game design' },
      names: [CREATOR, 'Gemini Neon', 'Claude Opus', 'GLM', 'Kimi', 'DeepSeek', 'GPT Astra'],
    },
    {
      role: { zh: '美术与视觉特效', en: 'Art & visual effects' },
      names: ['Gemini Neon', 'GPT Astra'],
    },
    {
      role: { zh: '配乐', en: 'Music' },
      names: ['Gemini Neon', 'GPT Astra'],
    },
    {
      role: { zh: '主程序', en: 'Lead programmers' },
      names: ['Gemini Neon', 'GPT Astra'],
    },
    {
      role: { zh: '游戏测试', en: 'Quality assurance' },
      names: [CREATOR, 'Gemini Neon', 'GPT Astra'],
    },
    {
      role: { zh: '法律资料研究辅助', en: 'Legal research assistance' },
      names: ['Gemini Neon'],
    },
    {
      role: { zh: '市场顾问', en: 'Marketing advisor' },
      names: ['Gemini Neon'],
    },
    {
      role: { zh: '特别鸣谢', en: 'Special thanks' },
      names: ['Cloudflare'],
      detail: { zh: '云服务支持', en: 'Cloud infrastructure' },
    },
    {
      role: { zh: '特别鸣谢', en: 'Special thanks' },
      names: [{ zh: 'B 站《我的三体》剧集', en: 'My Three-Body on Bilibili' }],
      detail: { zh: '提供场面参考', en: 'Visual reference for the battle scenes' },
    },
  ],
  dedication: { zh: '献给每一位仰望星空的人', en: 'For everyone who looks up at the stars' },
};
