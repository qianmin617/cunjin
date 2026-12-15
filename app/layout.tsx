import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "寸进 · 任务与日程工作台",
  description: "排得下、做得完、记得住：以日志为事实的个人任务与日程闭环",
  // 私人工具：不希望被搜索引擎收录
  robots: { index: false, follow: false },
};

const themeScript = `
try {
  var t = localStorage.getItem('theme');
  var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script async src="https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-analytics@latest/lib/analytics.global.js"></script>
      </head>
      <body>{children}</body>
    </html>
  );
}
