import type { ReactNode } from "react";

/**
 * 工具页配置：工具菜单、标签页、页面头部、SEO 元信息的唯一数据源。
 */
export type ToolPageConfig = {
  /** 工具唯一标识（标签页、面板注册表都使用它） */
  key: string;
  /** 工具名称（右上角工具菜单、标签页标题） */
  label: string;
  /** 工具简介（右上角工具菜单） */
  description: string;
  /** 路由地址（无标签页能力时的降级跳转地址） */
  href: string;
  /** 工具图标（Iconify 图标名） */
  icon: string;
  /** 页面主标题（h1） */
  h1: string;
  /** 主说明（header 第一段） */
  lead: ReactNode;
  /** 补充说明（header 第二段，可选） */
  subLead?: ReactNode;
  /** canonical/url 路径，例如 /sql-convert */
  path: string;
  /** 元数据 title */
  metaTitle: string;
  /** 元数据 description */
  metaDescription: string;
  /** OG/Twitter 的简短 title/description（可与 meta 相同或更短） */
  shareTitle: string;
  shareDescription: string;
  /** JSON-LD SoftwareApplication 信息 */
  jsonLd: {
    name: string;
    description: string;
  };
};

const csharp: ToolPageConfig = {
  key: "csharp",
  label: "C# 脚本转换器",
  description: "脚本 ⇄ 可调试 C# 文件",
  href: "/csharp-convert",
  icon: "mdi:language-csharp",
  h1: "C# 脚本转换器",
  lead: <>在左侧编辑脚本代码，右侧查看生成的可调试 C# 文件，可在底部配置数据源。</>,
  subLead: (
    <>
      功能：脚本与调试文件双向转换；支持一键替换 SqlSugar 数据源配置；代码仅在本地浏览器处理，不上传服务器。
    </>
  ),
  path: "/csharp-convert",
  metaTitle: "C# 脚本转换器 | 在线 C# Script 转 Debug 文件",
  metaDescription:
    "把 C# 脚本快速转换成可调试的 C# 文件，并支持反向转换与数据源配置替换。适用于快速定位问题与调试。",
  shareTitle: "C# 脚本转换器",
  shareDescription: "脚本 ⇄ 可调试 C# 文件，支持一键替换数据源配置。",
  jsonLd: {
    name: "C# 脚本转换器",
    description:
      "把 C# 脚本快速转换成可调试的 C# 文件，并支持反向转换与数据源配置替换。",
  },
};

const sql: ToolPageConfig = {
  key: "sql",
  label: "SQL 转换器",
  description: "提取 SQL / 反向生成 C# 字符串",
  href: "/sql-convert",
  icon: "mdi:database-search",
  h1: "SQL 转换器",
  lead: (
    <>
      粘贴包含 SQL 字符串的 C# 代码（如 <code>{`var sql = $@"..."`}</code> 或{" "}
      <code>{`var totalSql = $"..."`}</code>），自动提取 SQL；可填写外部变量并输出最终 SQL。
    </>
  ),
  subLead: (
    <>
      规则：识别 <code>@linename</code>、<code>{"{queryStartTime}"}</code> 等占位符；转换逻辑在本地浏览器执行，不上传服务器。
    </>
  ),
  path: "/sql-convert",
  metaTitle: "SQL 转换器 | 从 C# 提取 SQL / 反向生成字符串",
  metaDescription:
    "从 C# 代码中提取 SQL（支持 $@\"...\" / $\"...\"），识别 @param 与 {param} 变量并替换为实际值；也支持把 SQL 反向生成 var sql = $@\"...\"。",
  shareTitle: "SQL 转换器",
  shareDescription: "提取 C# 中的 SQL，变量替换，并可反向生成 C# 字符串。",
  jsonLd: {
    name: "SQL 转换器",
    description:
      "从 C# 代码中提取 SQL，识别并替换外部变量；支持将 SQL 反向生成 C# verbatim 字符串。",
  },
};

/** 以 key 索引的工具配置表 */
export const toolPages = { csharp, sql } as const satisfies Record<string, ToolPageConfig>;

/** 工具菜单 / 标签页使用的有序列表 */
export const toolPageList: readonly ToolPageConfig[] = [csharp, sql];

/** 根据 key 查找工具配置 */
export function getToolPage(key: string): ToolPageConfig | undefined {
  return toolPageList.find((tool) => tool.key === key);
}
