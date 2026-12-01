import type { Metadata } from "next";
import { toolPages } from "@/config/toolPages";
import {
  createToolMetadata,
  createToolPage,
} from "../_shared/toolPageFactory";

const cfg = toolPages.csharp;

export const metadata: Metadata = createToolMetadata(cfg);

const Page = createToolPage(cfg);
export default Page;
