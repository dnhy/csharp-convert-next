"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Icon } from "@iconify/react";
import { getToolPage } from "@/config/toolPages";
import { ToolTabContextMenu } from "./ToolTabContextMenu";
import { useToolTabs } from "./ToolTabsContext";
import type { ToolTabMenuAnchor, ToolTabsContextValue } from "./types";

/**
 * 工具标签栏：固定/未固定标签、激活高亮、关闭、中键关闭、拖拽排序、
 * 右键菜单入口、刷新旋转态、键盘漫游焦点、横向滚动。
 *
 * 数据与操作全部来自 ToolTabsContext；在上下文之外不渲染任何内容。
 */
export function ToolTabBar() {
  const api = useToolTabs();
  if (!api) return null;
  return <ToolTabBarInner api={api} />;
}

function ToolTabBarInner({ api }: { api: ToolTabsContextValue }) {
  const { tabs, activeKey, refreshingKey } = api;

  const [menuAnchor, setMenuAnchor] = useState<ToolTabMenuAnchor | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  /** 拖拽中的 key（ref 供原生拖拽事件在重渲染前同步读取） */
  const dragKeyRef = useRef<string | null>(null);
  /** key → 标签主体 DOM，用于焦点管理与插入位置测量 */
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const pinnedCount = tabs.reduce(
    (count, tab) => count + (tab.pinned ? 1 : 0),
    0,
  );

  // 激活标签变化时，保证它在横向滚动区域内可见（仅浏览器端执行）
  useEffect(() => {
    const element = tabRefs.current.get(activeKey);
    if (!element) return;
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeKey]);

  function resetDragState() {
    dragKeyRef.current = null;
    setDragKey(null);
    setDropIndex(null);
  }

  function handleDragStart(
    event: React.DragEvent<HTMLDivElement>,
    key: string,
  ) {
    dragKeyRef.current = key;
    setDragKey(key);
    setDropIndex(null);
    setMenuAnchor(null);
    event.dataTransfer.effectAllowed = "move";
    // Firefox 需要写入数据才会真正开始拖拽
    event.dataTransfer.setData("text/plain", key);
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    const fromKey = dragKeyRef.current;
    if (!fromKey) return;
    const movingTab = tabs.find((tab) => tab.key === fromKey);
    if (!movingTab) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";

    // 固定组只允许落在 [0, pinnedCount]，未固定组只允许落在 [pinnedCount, tabs.length]
    const minIndex = movingTab.pinned ? 0 : pinnedCount;
    const maxIndex = movingTab.pinned ? pinnedCount : tabs.length;

    // 以每个标签的中线判断插入位置；默认插到末尾（随后会被分组约束收敛）
    let nextIndex = tabs.length;
    for (let index = 0; index < tabs.length; index += 1) {
      const element = tabRefs.current.get(tabs[index].key);
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      if (event.clientX < rect.left + rect.width / 2) {
        nextIndex = index;
        break;
      }
    }
    setDropIndex(Math.min(Math.max(nextIndex, minIndex), maxIndex));
  }

  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    const related = event.relatedTarget;
    if (related instanceof Node && event.currentTarget.contains(related)) return;
    // 离开标签栏（含标签之间的缝隙）时隐藏指示线
    setDropIndex(null);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    const fromKey = dragKeyRef.current;
    if (!fromKey) return;
    event.preventDefault();
    // toIndex 是「移动前列表」的插入位置，直接交给 reducer 处理
    if (dropIndex !== null) api.moveTab(fromKey, dropIndex);
    resetDragState();
  }

  function handleDragEnd() {
    resetDragState();
  }

  function activateAndFocus(index: number) {
    const tab = tabs[index];
    if (!tab) return;
    api.activateTab(tab.key);
    tabRefs.current.get(tab.key)?.focus();
  }

  /** 关闭标签后把焦点还给新的激活标签，避免键盘用户焦点丢到 body */
  function closeTabAndRestoreFocus(key: string) {
    api.closeTab(key);
    requestAnimationFrame(() => {
      const activeTab = document.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      );
      activeTab?.focus({ preventScroll: true });
    });
  }

  function openMenuFromElement(key: string, element: HTMLElement) {
    // 键盘（Shift+F10 / ContextMenu 键）没有指针坐标，锚定到标签下方
    const rect = element.getBoundingClientRect();
    setMenuAnchor({ key, x: rect.left, y: rect.bottom + 4 });
  }

  function handleContextMenu(
    event: React.MouseEvent<HTMLDivElement>,
    key: string,
  ) {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const hasPointerPosition = event.clientX !== 0 || event.clientY !== 0;
    setMenuAnchor({
      key,
      x: hasPointerPosition ? event.clientX : rect.left,
      y: hasPointerPosition ? event.clientY : rect.bottom,
    });
  }

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
    index: number,
  ) {
    // 焦点在关闭按钮等子元素上时，不拦截按键（否则 Enter/Space 无法触发按钮原生激活）
    if (event.target !== event.currentTarget) return;

    const tab = tabs[index];
    if (!tab) return;

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        const offset = event.key === "ArrowRight" ? 1 : -1;
        activateAndFocus((index + offset + tabs.length) % tabs.length);
        break;
      }
      case "Home": {
        event.preventDefault();
        activateAndFocus(0);
        break;
      }
      case "End": {
        event.preventDefault();
        activateAndFocus(tabs.length - 1);
        break;
      }
      case "Enter":
      case " ": {
        event.preventDefault();
        api.activateTab(tab.key);
        break;
      }
      case "F10": {
        if (!event.shiftKey) break;
        event.preventDefault();
        openMenuFromElement(tab.key, event.currentTarget);
        break;
      }
      case "ContextMenu": {
        event.preventDefault();
        openMenuFromElement(tab.key, event.currentTarget);
        break;
      }
      default:
        break;
    }
  }

  return (
    <div className="relative bg-slate-100 dark:bg-dark-base">
      <div
        role="tablist"
        aria-label="工具标签页"
        aria-orientation="horizontal"
        className="no-scrollbar flex h-12 items-end gap-1 overflow-x-auto overflow-y-hidden px-2"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {tabs.map((tab, index) => {
          const page = getToolPage(tab.key);
          const label = page?.label ?? tab.key;
          const isActive = tab.key === activeKey;
          const isRefreshing = refreshingKey === tab.key;
          const isDragging = dragKey === tab.key;
          const closable = !tab.pinned && api.canClose(tab.key);

          return (
            <motion.div
              key={tab.key}
              role="presentation"
              // 切换标签动画：当前标签「长高」，未激活标签保持较矮
              initial={false}
              animate={{ height: isActive ? 44 : 38 }}
              transition={{ type: "spring", stiffness: 520, damping: 40 }}
              className="flex shrink-0"
            >
              <div
                ref={(element) => {
                  if (element) tabRefs.current.set(tab.key, element);
                  else tabRefs.current.delete(tab.key);
                }}
                role="tab"
                id={`tool-tab-${tab.key}`}
                data-tool-tab={tab.key}
                aria-selected={isActive}
                aria-controls={`tool-tabpanel-${tab.key}`}
                aria-busy={isRefreshing || undefined}
                aria-label={tab.pinned ? `${label}（已固定）` : label}
                tabIndex={isActive ? 0 : -1}
                title={page?.description ?? label}
                draggable
                onDragStart={(event) => handleDragStart(event, tab.key)}
                onDragEnd={handleDragEnd}
                onClick={() => {
                  setMenuAnchor(null);
                  api.activateTab(tab.key);
                }}
                onAuxClick={(event) => {
                  // 中键关闭（仅未固定且可关闭的标签）
                  if (event.button !== 1) return;
                  event.preventDefault();
                  if (closable) closeTabAndRestoreFocus(tab.key);
                }}
                onContextMenu={(event) => handleContextMenu(event, tab.key)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={[
                  "group relative z-10 flex h-full w-full cursor-pointer select-none items-center gap-1.5 rounded-t-md border border-b-0 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
                  tab.pinned ? "px-2 text-xs" : "px-3 text-sm",
                  isActive
                    ? // 暗色下用蓝色底 + 高亮描边 + 顶部蓝色投影，让选中标签更醒目
                      "border-slate-300 bg-white text-blue-600 shadow-sm dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200 dark:shadow-[inset_0_2px_0_0_rgba(96,165,250,0.9)]"
                    : "border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-dark-surface/70 dark:hover:text-slate-200",
                  isDragging ? "opacity-50" : "",
                ].join(" ")}
              >
                {/*
                  插入指示线以绝对定位叠加在标签上，避免插入额外 flex 项造成
                  布局抖动（抖动会让中线判定在拖拽时来回跳变）。
                */}
                {dragKey !== null && dropIndex === index ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-1 -left-0.5 w-0.5 rounded-full bg-blue-500 dark:bg-blue-400"
                  />
                ) : null}
                {dragKey !== null &&
                dropIndex === tabs.length &&
                index === tabs.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-1 -right-0.5 w-0.5 rounded-full bg-blue-500 dark:bg-blue-400"
                  />
                ) : null}
                {tab.pinned ? (
                  <Icon
                    icon="mdi:pin"
                    width={12}
                    height={12}
                    aria-hidden="true"
                    className="shrink-0 text-blue-500 dark:text-blue-400"
                  />
                ) : null}
                <Icon
                  icon={
                    isRefreshing
                      ? "mdi:loading"
                      : (page?.icon ?? "mdi:puzzle-outline")
                  }
                  width={tab.pinned ? 14 : 16}
                  height={tab.pinned ? 14 : 16}
                  aria-hidden="true"
                  className={isRefreshing ? "shrink-0 animate-spin" : "shrink-0"}
                />
                <span
                  className={[
                    "truncate",
                    tab.pinned ? "max-w-[120px] font-medium" : "max-w-[220px]",
                  ].join(" ")}
                >
                  {label}
                </span>
                {closable ? (
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    draggable={false}
                    aria-label={`关闭 ${label}`}
                    title="关闭标签"
                    onPointerDown={(event) => event.stopPropagation()}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      closeTabAndRestoreFocus(tab.key);
                    }}
                    className={[
                      "ml-0.5 grid h-4 w-4 cursor-pointer shrink-0 place-items-center rounded text-slate-400 transition-opacity",
                      "hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                      "dark:hover:bg-dark-border dark:hover:text-slate-200",
                      isActive
                        ? "opacity-100"
                        : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
                    ].join(" ")}
                  >
                    <Icon
                      icon="mdi:close"
                      width={12}
                      height={12}
                      aria-hidden="true"
                    />
                  </button>
                ) : null}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* 标签栏底线：激活标签的白底会盖住它，形成与内容区衔接的效果 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-px bg-slate-300 dark:bg-dark-border"
      />

      <ToolTabContextMenu
        anchor={menuAnchor}
        onRequestClose={() => setMenuAnchor(null)}
      />
    </div>
  );
}
