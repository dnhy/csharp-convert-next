import type { Metadata } from "next";
import React from "react";
import type { ToolPageConfig } from "@/config/toolPages";
import { ToolWorkspace } from "@/components/tool-tabs/ToolWorkspace";

export type { ToolPageConfig } from "@/config/toolPages";

export function createToolMetadata(cfg: ToolPageConfig): Metadata {
  const ogImagePath = `${cfg.path}/opengraph-image`;
  return {
    title: cfg.metaTitle,
    description: cfg.metaDescription,
    alternates: { canonical: cfg.path },
    openGraph: {
      title: cfg.shareTitle,
      description: cfg.shareDescription,
      url: cfg.path,
      type: "website",
      images: [
        {
          url: ogImagePath,
          width: 1200,
          height: 630,
          alt: cfg.shareTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: cfg.shareTitle,
      description: cfg.shareDescription,
      images: [ogImagePath],
    },
  };
}

export function ToolJsonLd({ cfg }: { cfg: ToolPageConfig }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: cfg.jsonLd.name,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    description: cfg.jsonLd.description,
    url: cfg.path,
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/**
 * 工具页工厂：输出 JSON-LD + 标签工作区（初始激活对应工具的标签）。
 * 页面头部/工具主体由 ToolWorkspace 内的 ToolPanel 渲染，以便多标签 keep-alive。
 */
export function createToolPage(cfg: ToolPageConfig) {
  return function ToolPage() {
    return (
      <>
        <ToolJsonLd cfg={cfg} />
        <ToolWorkspace initialKey={cfg.key} />
      </>
    );
  };
}
