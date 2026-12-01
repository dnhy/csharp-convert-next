"use client";

import React from "react";
import { ToolMenu } from "@/components/ToolMenu";
import { uiConfig } from "@/config/uiConfig";
import { getToolPage } from "@/config/toolPages";
import { ToolContent } from "./toolRegistry";

/**
 * 单个工具标签页的面板内容：页面头部（标题/说明/右上角工具菜单）+ 工具主体。
 * 每个已打开标签都会保留自己的面板（keep-alive），因此编辑器状态、滚动位置不会丢失。
 */
export function ToolPanel({ toolKey }: { toolKey: string }) {
  const page = getToolPage(toolKey);
  if (!page) return null;

  return (
    <div className="min-h-full bg-slate-100 px-2 py-4 dark:bg-dark-base">
      <div className="w-full space-y-6 rounded-none border-b border-slate-200 bg-white p-4 shadow-sm md:p-6 dark:border-dark-border dark:bg-dark-surface">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {page.h1}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {page.lead}
            </p>
            {page.subLead ? (
              <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
                {page.subLead}
              </p>
            ) : null}
          </div>
          <div className="pt-0.5">
            {uiConfig.enableToolMenu ? <ToolMenu /> : null}
          </div>
        </header>

        <ToolContent toolKey={toolKey} />
      </div>
    </div>
  );
}
