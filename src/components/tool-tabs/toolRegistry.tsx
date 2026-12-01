"use client";

import React from "react";
import { CSharpConvertClient } from "@/app/csharp-convert/CSharpConvertClient";
import { SqlConvertClient } from "@/app/sql-convert/SqlConvertClient";

/**
 * 工具 key → 工具主体组件的注册表。
 * 新增工具时：在 toolPages 中加配置，并在这里补充映射。
 */
export function ToolContent({ toolKey }: { toolKey: string }) {
  switch (toolKey) {
    case "csharp":
      return <CSharpConvertClient />;
    case "sql":
      return <SqlConvertClient />;
    default:
      return null;
  }
}
