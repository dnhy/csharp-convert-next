"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "@iconify/react";
import { toolPageList } from "@/config/toolPages";
import { useToolTabs } from "@/components/tool-tabs/ToolTabsContext";

function getActiveToolKey(pathname: string): string | null {
  // 按 href 前缀匹配：/sql-convert/* 也会被识别为 sql-convert
  const match = toolPageList.find(
    (tool) => pathname === tool.href || pathname.startsWith(`${tool.href}/`),
  );
  return match?.key ?? null;
}

export function ToolMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const toolTabs = useToolTabs();
  const tools = toolPageList;

  // 有标签页上下文时以激活标签为准，否则退化为按路由判断
  const activeKey = toolTabs?.activeKey ?? getActiveToolKey(pathname);
  const isToolOpen = (key: string) =>
    Boolean(toolTabs?.tabs.some((tab) => tab.key === key));

  const activeTool = tools.find((tool) => tool.key === activeKey) ?? null;

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (!open) return;
      const target = e.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!open) return;
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleOpenTool = (key: string, href: string) => {
    setOpen(false);
    if (key === activeKey) return;
    if (toolTabs) {
      // 以标签页方式打开（已打开则直接激活），不触发路由跳转
      toolTabs.openTab(key);
      return;
    }
    router.push(href);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 shadow-sm hover:border-blue-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-dark-border dark:bg-dark-surface dark:text-slate-300"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon icon="mdi:apps" width={18} height={18} />
        <span className="hidden sm:inline">
          {activeTool ? activeTool.label : "工具"}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="text-slate-500 dark:text-slate-400"
        >
          <Icon icon="mdi:chevron-down" width={18} height={18} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="tool-menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 500, damping: 35 }}
            className="absolute right-0 z-50 mt-2 w-[320px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-dark-border dark:bg-dark-surface"
            role="menu"
            aria-label="工具菜单"
          >
            <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-dark-border dark:bg-dark-surface dark:text-slate-400">
              选择工具
            </div>
            <div className="p-2">
              {tools.map((tool) => {
                const isActive = tool.key === activeKey;
                const isOpen = isToolOpen(tool.key);
                return (
                  <motion.button
                    key={tool.key}
                    type="button"
                    onClick={() => handleOpenTool(tool.key, tool.href)}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ type: "spring", stiffness: 700, damping: 40 }}
                    className={[
                      "w-full rounded-md px-3 py-2 text-left",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                      isActive
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        : "text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-dark-surface",
                    ].join(" ")}
                    role="menuitem"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className={[
                            "mt-0.5 shrink-0",
                            isActive
                              ? "text-blue-600 dark:text-blue-300"
                              : "text-slate-500 dark:text-slate-400",
                          ].join(" ")}
                        >
                          <Icon icon={tool.icon} width={18} height={18} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {tool.label}
                          </div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {tool.description}
                          </div>
                        </div>
                      </div>
                      <div className="pt-0.5">
                        {isActive ? (
                          <motion.span
                            layoutId="tool-menu-active"
                            className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                          >
                            当前
                          </motion.span>
                        ) : isOpen ? (
                          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">
                            已打开
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-dark-border dark:text-slate-300">
                            打开
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
