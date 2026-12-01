"use client";

import { createContext, useContext } from "react";
import type { ToolTabsContextValue } from "./types";

/**
 * 工具标签页上下文。
 * 在 ToolWorkspace 内部提供；ToolMenu / ToolTabBar / 右键菜单通过 useToolTabs() 读取。
 * 在 ToolWorkspace 之外（例如没有标签页能力的页面）读取结果为 null。
 */
export const ToolTabsContext = createContext<ToolTabsContextValue | null>(null);

export function useToolTabs(): ToolTabsContextValue | null {
  return useContext(ToolTabsContext);
}
