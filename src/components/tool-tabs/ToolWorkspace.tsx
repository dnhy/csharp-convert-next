"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { getToolPage } from "@/config/toolPages";
import { ToolPanel } from "./ToolPanel";
import { ToolTabBar } from "./ToolTabBar";
import { ToolTabsContext } from "./ToolTabsContext";
import type { ToolTab, ToolTabsContextValue } from "./types";

type WorkspaceState = {
  tabs: ToolTab[];
  activeKey: string;
};

type WorkspaceAction =
  | { type: "open"; key: string }
  | { type: "activate"; key: string }
  | { type: "close"; key: string }
  | { type: "closeRight"; key: string }
  | { type: "togglePin"; key: string }
  | { type: "refresh"; key: string }
  | { type: "move"; fromKey: string; toIndex: number };

/** 标签排序不变量：固定标签在前、未固定标签在后，组内保持相对顺序 */
function pinFirst(tabs: ToolTab[]): ToolTab[] {
  return [
    ...tabs.filter((tab) => tab.pinned),
    ...tabs.filter((tab) => !tab.pinned),
  ];
}

function createInitialState(initialKey: string): WorkspaceState {
  return {
    tabs: [{ key: initialKey, pinned: false, nonce: 0 }],
    activeKey: initialKey,
  };
}

function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  switch (action.type) {
    case "open": {
      // 只允许打开配置中存在的工具
      if (!getToolPage(action.key)) return state;
      if (state.tabs.some((tab) => tab.key === action.key)) {
        if (state.activeKey === action.key) return state;
        return { ...state, activeKey: action.key };
      }
      return {
        tabs: [...state.tabs, { key: action.key, pinned: false, nonce: 0 }],
        activeKey: action.key,
      };
    }

    case "activate": {
      if (!state.tabs.some((tab) => tab.key === action.key)) return state;
      if (state.activeKey === action.key) return state;
      return { ...state, activeKey: action.key };
    }

    case "close": {
      const index = state.tabs.findIndex((tab) => tab.key === action.key);
      if (index < 0) return state;
      const target = state.tabs[index];
      // 固定标签、唯一标签不可关闭
      if (target.pinned || state.tabs.length <= 1) return state;

      const tabs = state.tabs.filter((_, tabIndex) => tabIndex !== index);
      let activeKey = state.activeKey;
      if (state.activeKey === action.key) {
        // 优先激活右侧邻居，没有则激活左侧，最后兜底第一个
        const next = tabs[index] ?? tabs[index - 1] ?? tabs[0];
        activeKey = next.key;
      }
      return { tabs, activeKey };
    }

    case "closeRight": {
      const index = state.tabs.findIndex((tab) => tab.key === action.key);
      if (index < 0) return state;

      const removed = state.tabs
        .slice(index + 1)
        .filter((tab) => !tab.pinned);
      if (removed.length === 0) return state;

      const removedKeys = new Set(removed.map((tab) => tab.key));
      const tabs = state.tabs.filter(
        (tab, tabIndex) => tabIndex <= index || tab.pinned,
      );
      const activeKey = removedKeys.has(state.activeKey)
        ? state.tabs[index].key
        : state.activeKey;
      return { tabs, activeKey };
    }

    case "togglePin": {
      if (!state.tabs.some((tab) => tab.key === action.key)) return state;
      const tabs = state.tabs.map((tab) =>
        tab.key === action.key ? { ...tab, pinned: !tab.pinned } : tab,
      );
      return { ...state, tabs: pinFirst(tabs) };
    }

    case "refresh": {
      if (!state.tabs.some((tab) => tab.key === action.key)) return state;
      const tabs = state.tabs.map((tab) =>
        tab.key === action.key ? { ...tab, nonce: tab.nonce + 1 } : tab,
      );
      return { ...state, tabs };
    }

    case "move": {
      const fromIndex = state.tabs.findIndex(
        (tab) => tab.key === action.fromKey,
      );
      if (fromIndex < 0 || state.tabs.length < 2) return state;

      const moving = state.tabs[fromIndex];
      const pinnedCount = state.tabs.filter((tab) => tab.pinned).length;
      // 固定组只允许落在 [0, pinnedCount]，未固定组只允许落在 [pinnedCount, tabs.length]
      const min = moving.pinned ? 0 : pinnedCount;
      const max = moving.pinned ? pinnedCount : state.tabs.length;
      const targetIndex = Math.min(
        Math.max(Math.round(action.toIndex), min),
        max,
      );

      const remaining = state.tabs.filter(
        (_, tabIndex) => tabIndex !== fromIndex,
      );
      const insertIndex =
        targetIndex - (fromIndex < targetIndex ? 1 : 0);
      const tabs = [
        ...remaining.slice(0, insertIndex),
        moving,
        ...remaining.slice(insertIndex),
      ];

      if (tabs.every((tab, tabIndex) => tab === state.tabs[tabIndex])) {
        return state;
      }
      return { ...state, tabs };
    }

    default:
      return state;
  }
}

export function ToolWorkspace({ initialKey }: { initialKey: string }) {
  const [state, dispatch] = useReducer(
    workspaceReducer,
    initialKey,
    createInitialState,
  );
  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 卸载时清理刷新态计时器
  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // 标签切换不改变路由，这里手动同步浏览器标题
  useEffect(() => {
    const page = getToolPage(state.activeKey);
    if (page) {
      document.title = page.metaTitle;
    }
  }, [state.activeKey]);

  const openTab = useCallback((key: string) => {
    dispatch({ type: "open", key });
  }, []);

  const activateTab = useCallback((key: string) => {
    dispatch({ type: "activate", key });
  }, []);

  const closeTab = useCallback((key: string) => {
    dispatch({ type: "close", key });
  }, []);

  const closeTabsToRight = useCallback((key: string) => {
    dispatch({ type: "closeRight", key });
  }, []);

  const togglePin = useCallback((key: string) => {
    dispatch({ type: "togglePin", key });
  }, []);

  const refreshTab = useCallback((key: string) => {
    dispatch({ type: "refresh", key });
    setRefreshingKey(key);
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = setTimeout(() => {
      setRefreshingKey(null);
    }, 700);
  }, []);

  const moveTab = useCallback((fromKey: string, toIndex: number) => {
    dispatch({ type: "move", fromKey, toIndex });
  }, []);

  const { tabs, activeKey } = state;

  const canClose = useCallback(
    (key: string) => {
      if (tabs.length <= 1) return false;
      const tab = tabs.find((item) => item.key === key);
      return Boolean(tab && !tab.pinned);
    },
    [tabs],
  );

  const canCloseRight = useCallback(
    (key: string) => {
      const index = tabs.findIndex((tab) => tab.key === key);
      if (index < 0) return false;
      return tabs.slice(index + 1).some((tab) => !tab.pinned);
    },
    [tabs],
  );

  const isPinned = useCallback(
    (key: string) => {
      return tabs.find((tab) => tab.key === key)?.pinned ?? false;
    },
    [tabs],
  );

  const contextValue = useMemo<ToolTabsContextValue>(
    () => ({
      tabs,
      activeKey,
      refreshingKey,
      openTab,
      activateTab,
      closeTab,
      closeTabsToRight,
      togglePin,
      refreshTab,
      moveTab,
      canClose,
      canCloseRight,
      isPinned,
    }),
    [
      tabs,
      activeKey,
      refreshingKey,
      openTab,
      activateTab,
      closeTab,
      closeTabsToRight,
      togglePin,
      refreshTab,
      moveTab,
      canClose,
      canCloseRight,
      isPinned,
    ],
  );

  return (
    <ToolTabsContext.Provider value={contextValue}>
      <div className="flex h-dvh flex-col overflow-hidden bg-slate-100 dark:bg-dark-base">
        <ToolTabBar />
        <div className="relative min-h-0 flex-1">
          {tabs.map((tab) => {
            const isActive = tab.key === activeKey;
            return (
              <section
                // nonce 变化时重新挂载面板，模拟页面刷新
                key={`${tab.key}-${tab.nonce}`}
                role="tabpanel"
                id={`tool-tabpanel-${tab.key}`}
                aria-labelledby={`tool-tab-${tab.key}`}
                aria-hidden={isActive ? undefined : true}
                inert={isActive ? undefined : true}
                className={[
                  "absolute inset-0 overflow-y-auto overscroll-contain",
                  isActive ? "visible" : "invisible pointer-events-none",
                ].join(" ")}
              >
                <ToolPanel toolKey={tab.key} />
              </section>
            );
          })}
        </div>
      </div>
    </ToolTabsContext.Provider>
  );
}
