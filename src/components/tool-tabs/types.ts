/**
 * 工具标签页（Tool Tabs）共享类型定义。
 *
 * 约定：
 * - tab 的 key 与 toolPages 配置中的 key 一致；
 * - tabs 数组始终满足「固定标签在前，未固定标签在后」，组内保持相对顺序；
 * - 固定标签不可关闭，且「关闭右侧」不会关闭固定标签。
 */

export type ToolTab = {
  /** 工具唯一标识，与 toolPages 的 key 一致 */
  key: string;
  /** 是否已固定（固定标签置顶展示且不可关闭） */
  pinned: boolean;
  /** 刷新计数：递增时对应面板会重新挂载，用于模拟「刷新页面」 */
  nonce: number;
};

/** 右键菜单锚点（视口坐标，单位 px） */
export type ToolTabMenuAnchor = {
  key: string;
  x: number;
  y: number;
};

export type ToolTabsContextValue = {
  /** 当前已打开的全部标签（固定在前） */
  tabs: readonly ToolTab[];
  /** 当前激活标签的 key */
  activeKey: string;
  /** 正在刷新中的标签 key，用于展示加载态；无则为 null */
  refreshingKey: string | null;
  /** 打开标签（已存在则激活）并切换到该标签 */
  openTab: (key: string) => void;
  /** 激活已存在的标签 */
  activateTab: (key: string) => void;
  /** 关闭标签；固定标签或唯一标签不会被关闭 */
  closeTab: (key: string) => void;
  /** 关闭该标签右侧所有「未固定」标签 */
  closeTabsToRight: (key: string) => void;
  /** 固定 / 取消固定 */
  togglePin: (key: string) => void;
  /** 刷新标签内容（重新挂载面板） */
  refreshTab: (key: string) => void;
  /**
   * 拖拽排序：把 fromKey 移动到当前列表的 toIndex 之前。
   * toIndex 使用「移动前」的列表坐标（0 ~ tabs.length），
   * 实现内部会根据固定分组自动收敛到合法范围。
   */
  moveTab: (fromKey: string, toIndex: number) => void;
  /** 是否可关闭：存在、未固定、且不是唯一标签 */
  canClose: (key: string) => boolean;
  /** 该标签右侧是否存在可关闭（未固定）的标签 */
  canCloseRight: (key: string) => boolean;
  /** 是否已固定 */
  isPinned: (key: string) => boolean;
};
