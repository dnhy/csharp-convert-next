"use client";

import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { Icon } from "@iconify/react";
import { useToolTabs } from "./ToolTabsContext";
import type { ToolTabMenuAnchor } from "./types";

type ToolTabContextMenuProps = {
  anchor: ToolTabMenuAnchor | null;
  onRequestClose: () => void;
};

type ContextMenuItem = {
  id: string;
  label: string;
  icon: string;
  disabled: boolean;
  onSelect: () => void;
};

/** 菜单与视口边缘之间保留的最小间距（px） */
const VIEWPORT_MARGIN = 8;

/**
 * portal 只能在浏览器中使用。
 * 该常量在模块加载时求值：SSR 阶段为 false，浏览器端为 true，
 * 从而保证服务端渲染不会访问 document 导致崩溃。
 */
const canUsePortal = typeof document !== "undefined";

/** 服务端渲染时 useLayoutEffect 不会执行，用 useEffect 兜底以消除 React 告警 */
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 读取当前可用（未被禁用）的菜单项按钮，供自动聚焦与方向键循环使用 */
function getEnabledMenuItems(menu: HTMLElement | null): HTMLButtonElement[] {
  if (!menu) return [];
  return Array.from(
    menu.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not([disabled])',
    ),
  );
}

/**
 * 标签右键菜单。
 *
 * - 菜单锚点来自 ToolTabBar 的 contextmenu 事件（视口坐标），
 *   通过 portal 渲染到 document.body，避免被标签栏的 overflow 裁剪；
 * - 先以锚点坐标隐藏渲染，useLayoutEffect 测量真实尺寸后 clamp 到视口内再显示；
 * - 关闭时机：点击菜单外部、Escape、resize、任意容器滚动；
 * - 键盘：打开后聚焦第一个可用项，ArrowUp/ArrowDown 循环切换焦点，
 *   Enter/Space 由原生 <button> 激活行为触发（即触发 onClick）。
 */
export function ToolTabContextMenu({
  anchor,
  onRequestClose,
}: ToolTabContextMenuProps) {
  const toolTabs = useToolTabs();
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isOpen = anchor !== null && toolTabs !== null;

  // 统一注册/清理全局关闭监听
  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      onRequestClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onRequestClose();
    }

    function handleDismiss() {
      onRequestClose();
    }

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleDismiss);
    // capture 才能捕获任意滚动容器的 scroll（scroll 不冒泡）
    window.addEventListener("scroll", handleDismiss, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleDismiss);
      window.removeEventListener("scroll", handleDismiss, true);
    };
  }, [isOpen, onRequestClose]);

  // 用基础类型作为依赖，避免父组件重建同样坐标的 anchor 对象时重复测量/抢焦点
  const anchorKey = anchor?.key ?? null;
  const anchorX = anchor?.x ?? 0;
  const anchorY = anchor?.y ?? 0;

  // 视口定位：隐藏渲染 → 测量 → clamp → 显示，并在同一帧内聚焦第一个可用菜单项
  useIsomorphicLayoutEffect(() => {
    if (!isOpen || anchorKey === null) return;
    const menu = menuRef.current;
    if (!menu) return;

    const { width, height } = menu.getBoundingClientRect();
    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - width - VIEWPORT_MARGIN,
    );
    const maxTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - height - VIEWPORT_MARGIN,
    );
    const left = Math.min(Math.max(VIEWPORT_MARGIN, anchorX), maxLeft);
    const top = Math.min(Math.max(VIEWPORT_MARGIN, anchorY), maxTop);

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.visibility = "visible";

    getEnabledMenuItems(menu)[0]?.focus({ preventScroll: true });
  }, [isOpen, anchorKey, anchorX, anchorY]);

  if (!isOpen || anchor === null || toolTabs === null || !canUsePortal) {
    return null;
  }

  const tabKey = anchor.key;
  const pinned = toolTabs.isPinned(tabKey);

  const items: ContextMenuItem[] = [
    {
      id: "refresh",
      label: "刷新",
      icon: "mdi:refresh",
      disabled: false,
      onSelect: () => toolTabs.refreshTab(tabKey),
    },
    {
      id: "close",
      label: "关闭标签",
      icon: "mdi:close",
      disabled: !toolTabs.canClose(tabKey),
      onSelect: () => toolTabs.closeTab(tabKey),
    },
    {
      id: "close-right",
      label: "关闭右侧标签",
      icon: "mdi:arrow-collapse-right",
      disabled: !toolTabs.canCloseRight(tabKey),
      onSelect: () => toolTabs.closeTabsToRight(tabKey),
    },
    {
      id: "pin",
      label: pinned ? "取消固定" : "固定标签",
      icon: pinned ? "mdi:pin-off" : "mdi:pin",
      disabled: false,
      onSelect: () => toolTabs.togglePin(tabKey),
    },
  ];

  function handleSelect(item: ContextMenuItem) {
    if (item.disabled) return;
    item.onSelect();
    onRequestClose();
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();

    const buttons = getEnabledMenuItems(menuRef.current);
    if (buttons.length === 0) return;

    const activeElement = document.activeElement;
    const currentIndex =
      activeElement instanceof HTMLButtonElement
        ? buttons.indexOf(activeElement)
        : -1;
    const step = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? step === 1
          ? 0
          : buttons.length - 1
        : (currentIndex + step + buttons.length) % buttons.length;

    buttons[nextIndex]?.focus({ preventScroll: true });
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="标签操作"
      tabIndex={-1}
      onKeyDown={handleMenuKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed z-[1300] min-w-[190px] rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-dark-border dark:bg-dark-surface"
      style={{ left: anchor.x, top: anchor.y, visibility: "hidden" }}
    >
      {items.map((item, index) => (
        <Fragment key={item.id}>
          {/* 「固定 / 取消固定」之前展示分隔线 */}
          {index === items.length - 1 ? (
            <div
              role="separator"
              className="my-1 h-px bg-slate-200 dark:bg-dark-border"
            />
          ) : null}
          <button
            type="button"
            role="menuitem"
            aria-disabled={item.disabled}
            disabled={item.disabled}
            onClick={() => handleSelect(item)}
            className={[
              "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 dark:text-slate-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
              item.disabled
                ? "cursor-not-allowed opacity-40"
                : "cursor-pointer hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-[#222] dark:focus:bg-[#222]",
            ].join(" ")}
          >
            <Icon
              icon={item.icon}
              width={16}
              height={16}
              aria-hidden="true"
              className="shrink-0"
            />
            <span className="truncate">{item.label}</span>
          </button>
        </Fragment>
      ))}
    </div>,
    document.body,
  );
}
