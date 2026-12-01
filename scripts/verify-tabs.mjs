#!/usr/bin/env node
/**
 * 标签页功能 E2E 验证脚本（无第三方依赖，使用 Chrome DevTools Protocol）
 *
 * 前置：Next dev server 已在 BASE_URL 启动（默认 http://127.0.0.1:3100）。
 * 运行：node scripts/verify-tabs.mjs
 *
 * 覆盖：标签打开/切换/关闭/固定/取消固定/拖拽排序/关闭右侧/右键刷新、
 *       切换保留编辑器内容、明暗主题截图、控制台错误收集。
 */
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3100";
const CDP_PORT = Number(process.env.CDP_PORT || 9222);
const BROWSER_PATH =
  process.env.BROWSER_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const ARTIFACTS_DIR = path.resolve("e2e-artifacts");

const results = [];
let failed = 0;

function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CDP {
  #ws;
  #id = 0;
  #pending = new Map();
  #listeners = new Map();

  constructor(ws) {
    this.#ws = ws;
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("WebSocket 连接失败: " + url));
    });
    const client = new CDP(ws);
    ws.onmessage = (event) => client.#onMessage(event);
    return client;
  }

  #onMessage(event) {
    const message = JSON.parse(event.data);
    if (message.id) {
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      this.#pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
      return;
    }
    if (message.method) {
      for (const listener of this.#listeners.get(message.method) || []) {
        listener(message.params);
      }
    }
  }

  send(method, params = {}) {
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, listener) {
    this.#listeners.set(method, [
      ...(this.#listeners.get(method) || []),
      listener,
    ]);
  }

  once(method, timeout = 60000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`等待事件超时: ${method}`)),
        timeout,
      );
      const listener = (params) => {
        clearTimeout(timer);
        this.#listeners.set(
          method,
          (this.#listeners.get(method) || []).filter((fn) => fn !== listener),
        );
        resolve(params);
      };
      this.on(method, listener);
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      const description =
        response.exceptionDetails.exception?.description ||
        response.exceptionDetails.text;
      throw new Error(`页面脚本错误: ${description}`);
    }
    return response.result.value;
  }

  close() {
    try {
      this.#ws.close();
    } catch {
      // ignore
    }
  }
}

const HELPERS = String.raw`
window.__t = {
  q(sel, root) { return (root || document).querySelector(sel); },
  qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); },
  sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); },
  tabs() {
    return this.qa('[role="tab"]').map(function (el) {
      return {
        key: el.getAttribute('data-tool-tab') || el.id.replace(/^tool-tab-/, ''),
        label: (el.textContent || '').trim(),
        active: el.getAttribute('aria-selected') === 'true',
        hasClose: !!el.querySelector('button[aria-label^="关闭"]'),
      };
    });
  },
  tabKeys() { return this.tabs().map(function (t) { return t.key; }); },
  visiblePanel() {
    return this.qa('[role="tabpanel"]').find(function (p) {
      return getComputedStyle(p).visibility !== 'hidden';
    }) || null;
  },
  panelFor(key) {
    return this.qa('[role="tabpanel"]').find(function (p) {
      return (p.getAttribute('aria-labelledby') || '') === 'tool-tab-' + key;
    }) || null;
  },
  h1Text() {
    var root = this.visiblePanel();
    var el = root ? root.querySelector('h1') : document.querySelector('h1');
    return el ? (el.textContent || '').trim() : '';
  },
  clickTab(key) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    if (el) { el.click(); return true; }
    return false;
  },
  closeButtonFor(key) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    return el ? el.querySelector('button[aria-label^="关闭"]') : null;
  },
  clickCloseButton(key) {
    var btn = this.closeButtonFor(key);
    if (btn) { btn.click(); return true; }
    return false;
  },
  focusCloseButton(key) {
    var btn = this.closeButtonFor(key);
    if (!btn) return false;
    btn.focus();
    return document.activeElement === btn;
  },
  visibleToolMenuButton() {
    return this.qa('button[aria-haspopup="menu"]').find(function (b) {
      return getComputedStyle(b).visibility !== 'hidden' && b.getBoundingClientRect().width > 0;
    }) || null;
  },
  openToolMenu() {
    var b = this.visibleToolMenuButton();
    if (b) { b.click(); return true; }
    return false;
  },
  menuItems() {
    return this.qa('[role="menuitem"]').map(function (el) {
      return {
        label: (el.textContent || '').trim(),
        disabled: el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled') || el.className.indexOf('cursor-not-allowed') >= 0
      };
    });
  },
  menuItemTexts() { return this.menuItems().map(function (i) { return i.label; }); },
  menuItemDisabled(label) {
    var item = this.menuItems().find(function (i) { return i.label.indexOf(label) >= 0; });
    return item ? item.disabled : null;
  },
  clickMenuItem(label) {
    var item = this.qa('[role="menuitem"]').find(function (el) {
      var text = (el.textContent || '');
      var disabled = el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled');
      return text.indexOf(label) >= 0 && !disabled;
    });
    if (item) { item.click(); return true; }
    return false;
  },
  rightClickTab(key) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    if (!el) return false;
    var r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 2
    }));
    return true;
  },
  fireDrag(type, el, dt, clientX, clientY) {
    var init = { bubbles: true, cancelable: true, clientX: clientX, clientY: clientY };
    var ev;
    try {
      ev = new DragEvent(type, Object.assign({ dataTransfer: dt }, init));
    } catch (err) {
      ev = new Event(type, init);
      try { Object.defineProperty(ev, 'clientX', { value: clientX }); } catch (e) {}
      try { Object.defineProperty(ev, 'clientY', { value: clientY }); } catch (e) {}
      if (dt) { try { Object.defineProperty(ev, 'dataTransfer', { value: dt }); } catch (e) {} }
    }
    el.dispatchEvent(ev);
  },
  dragStartFrom(key) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    if (!el) return false;
    var dt;
    try { dt = new DataTransfer(); } catch (err) { dt = null; }
    window.__dragDT = dt;
    var r = el.getBoundingClientRect();
    this.fireDrag('dragstart', el, dt, r.left + r.width / 2, r.top + r.height / 2);
    return true;
  },
  dragOverTo(key, side) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var xx = side === 'left' ? r.left + 2 : r.right - 2;
    this.fireDrag('dragover', el, window.__dragDT || null, xx, r.top + r.height / 2);
    return true;
  },
  dragDropTo(key, side) {
    var el = this.q('[data-tool-tab="' + key + '"]');
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var xx = side === 'left' ? r.left + 2 : r.right - 2;
    this.fireDrag('drop', el, window.__dragDT || null, xx, r.top + r.height / 2);
    this.fireDrag('dragend', el, window.__dragDT || null, xx, r.top + r.height / 2);
    window.__dragDT = null;
    return true;
  },
  focusEditor(key) {
    var p = this.panelFor(key);
    var content = p ? p.querySelector('.cm-content') : null;
    if (!content) return false;
    content.focus();
    return document.activeElement === content;
  },
  editorText(key) {
    var p = this.panelFor(key);
    var content = p ? p.querySelector('.cm-content') : null;
    return content ? (content.textContent || '') : '';
  },
  markPanel(key) {
    var p = this.panelFor(key);
    if (!p) return false;
    p.setAttribute('data-e2e-marker', '1');
    return true;
  },
  hasMarker(key) {
    var p = this.panelFor(key);
    return !!p && p.getAttribute('data-e2e-marker') === '1';
  },
  clickOutside() {
    document.body.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, clientX: 2, clientY: 2
    }));
    return true;
  },
  tabBarStyle() {
    var list = this.q('[role="tablist"]');
    var tab = this.q('[data-tool-tab]');
    if (!list || !tab) return null;
    var listRect = list.getBoundingClientRect();
    var tabRect = tab.getBoundingClientRect();
    var listStyle = getComputedStyle(list);
    return {
      overflowY: listStyle.overflowY,
      hasVerticalOverflow: list.scrollHeight > list.clientHeight + 1,
      hasHorizontalScrollbar: list.offsetHeight - list.clientHeight > 1,
      pointerCursor: getComputedStyle(tab).cursor,
      topGap: Math.round(tabRect.top - listRect.top),
      tabHeight: Math.round(tabRect.height),
      tabBarHeight: Math.round(listRect.height),
    };
  },
  activePanelOpacity() {
    var panel = this.visiblePanel();
    return panel ? Number(getComputedStyle(panel).opacity) : null;
  },
  tabHeights() {
    var map = {};
    this.qa('[data-tool-tab]').forEach(function (el) {
      map[el.getAttribute('data-tool-tab')] =
        Math.round(el.getBoundingClientRect().height * 10) / 10;
    });
    return map;
  }
};
true;
`;

async function main() {
  await mkdir(ARTIFACTS_DIR, { recursive: true });
  const userDataDir = await mkdtemp(path.join(tmpdir(), "dsh-e2e-"));
  const browser = spawn(
    BROWSER_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--hide-scrollbars",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1440,1000",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let cdp = null;
  const consoleErrors = [];
  try {
    // 等待 CDP 就绪
    let version = null;
    for (let i = 0; i < 120; i += 1) {
      try {
        const response = await fetch(
          `http://127.0.0.1:${CDP_PORT}/json/version`,
        );
        version = await response.json();
        break;
      } catch {
        await sleep(250);
      }
    }
    if (!version) throw new Error("浏览器 CDP 未就绪");

    const targets = await (
      await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)
    ).json();
    const page = targets.find((target) => target.type === "page");
    if (!page) throw new Error("找不到页面 target");
    cdp = await CDP.connect(page.webSocketDebuggerUrl);

    cdp.on("Runtime.consoleAPICalled", (params) => {
      if (params.type !== "error") return;
      const text = (params.args || [])
        .map((arg) => arg.value ?? arg.description ?? "")
        .join(" ");
      consoleErrors.push(text);
    });
    cdp.on("Runtime.exceptionThrown", (params) => {
      consoleErrors.push(
        params.exceptionDetails?.exception?.description ||
          params.exceptionDetails?.text ||
          "unknown exception",
      );
    });

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");

    const evaluate = (expression) => cdp.evaluate(expression);

    async function waitFor(expression, timeout = 60000, label = expression) {
      const started = Date.now();
      let lastError = null;
      while (Date.now() - started < timeout) {
        try {
          if (await evaluate(`Boolean(${expression})`)) return;
        } catch (error) {
          lastError = error;
        }
        await sleep(200);
      }
      throw new Error(
        `等待超时: ${label}${lastError ? ` (${lastError.message})` : ""}`,
      );
    }

    async function goto(url) {
      const loaded = cdp.once("Page.loadEventFired", 180000).catch(() => null);
      await cdp.send("Page.navigate", { url });
      await loaded;
      await sleep(600);
      await evaluate(HELPERS);
    }

    async function screenshot(name) {
      await sleep(400);
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
      });
      await writeFile(path.join(ARTIFACTS_DIR, name), Buffer.from(data, "base64"));
      console.log(`SHOT  ${name}`);
    }

    async function openTool(keyLabel) {
      await evaluate("window.__t.openToolMenu()");
      await sleep(450);
      const clicked = await evaluate(
        `(function () { return window.__t.clickMenuItem(${JSON.stringify(
          keyLabel,
        )}); })()`,
      );
      if (!clicked) throw new Error(`工具菜单中找不到: ${keyLabel}`);
      await sleep(450);
    }

    async function openTabMenu(key) {
      await evaluate(
        `(function () { return window.__t.rightClickTab(${JSON.stringify(
          key,
        )}); })()`,
      );
      await sleep(450);
    }

    // -------- 1. 初始加载 --------
    await goto(`${BASE_URL}/csharp-convert`);
    await waitFor(
      `document.querySelector('[role="tablist"]')`,
      180000,
      "标签栏渲染",
    );
    await waitFor(
      `document.querySelectorAll('.cm-editor').length >= 2`,
      60000,
      "编辑器渲染",
    );

    const initialTabs = await evaluate("window.__t.tabs()");
    check("初始仅一个 C# 标签", initialTabs.length === 1 && initialTabs[0].key === "csharp", JSON.stringify(initialTabs.map((t) => t.key)));
    check("初始 C# 标签处于激活态", initialTabs[0]?.active === true);
    check("页面 header 正常渲染", (await evaluate("window.__t.h1Text()")).includes("C# 脚本转换器"));
    check("页面存在两个代码编辑器", (await evaluate("document.querySelectorAll('.cm-editor').length")) >= 2);

    const tabBarStyle = await evaluate("window.__t.tabBarStyle()");
    check(
      "标签栏无垂直溢出（不再出现右侧滚动条）",
      tabBarStyle?.hasVerticalOverflow === false,
      JSON.stringify(tabBarStyle),
    );
    check(
      "标签栏隐藏滚动条（overflow-y: hidden）",
      tabBarStyle?.overflowY === "hidden",
    );
    check(
      "标签栏无横向滚动条占位",
      tabBarStyle?.hasHorizontalScrollbar === false,
    );
    check("鼠标悬停标签为 pointer 光标", tabBarStyle?.pointerCursor === "pointer");
    check(
      "标签顶部保留空隙",
      typeof tabBarStyle?.topGap === "number" && tabBarStyle.topGap >= 2,
      `topGap=${tabBarStyle?.topGap}px`,
    );
    await screenshot("01-light-initial.png");

    // -------- 2. 编辑器输入 & 打开 SQL 标签 --------
    await evaluate("window.__t.focusEditor('csharp')");
    await cdp.send("Input.insertText", { text: "__KEEP_ALIVE__" });
    await sleep(400);
    const typed = await evaluate("window.__t.editorText('csharp')");
    check("C# 编辑器可输入内容", typed.includes("__KEEP_ALIVE__"), typed.slice(0, 40));

    await openTool("SQL 转换器");
    await waitFor("window.__t.tabs().length === 2", 15000, "打开 SQL 标签");
    const afterOpen = await evaluate("window.__t.tabs()");
    check("工具菜单可打开第二个标签", afterOpen.length === 2 && afterOpen[1].key === "sql", JSON.stringify(afterOpen.map((t) => t.key)));
    check("新打开的 SQL 标签自动激活", afterOpen[1]?.active === true);
    check("SQL 面板可见且 header 正确", (await evaluate("window.__t.h1Text()")).includes("SQL 转换器"));
    check(
      "切换到 SQL 后 C# 面板仍保留在 DOM（keep-alive）",
      await evaluate("!!window.__t.panelFor('csharp')"),
    );
    check(
      "切换到 SQL 后 C# 编辑器内容未丢失",
      (await evaluate("window.__t.editorText('csharp')")).includes("__KEEP_ALIVE__"),
    );
    await screenshot("02-light-two-tabs.png");

    // -------- 3. 标签点击切换 + 切换动画 --------
    await evaluate("window.__t.clickTab('csharp')");
    await sleep(400);
    check("点击标签可切回 C#", (await evaluate("window.__t.h1Text()")).includes("C# 脚本转换器"));
    check("切回后 C# 输入内容仍在", (await evaluate("window.__t.editorText('csharp')")).includes("__KEEP_ALIVE__"));

    // 切到 SQL 的瞬间：打开的标签应处于「长高」动画中
    await evaluate("window.__t.clickTab('sql')");
    await sleep(50);
    const midHeights = await evaluate("window.__t.tabHeights()");
    await sleep(550);
    const endHeights = await evaluate("window.__t.tabHeights()");
    check(
      "切换标签时激活标签播放长高动画",
      Boolean(midHeights) &&
        midHeights.sql > 38 &&
        midHeights.sql < 44 &&
        Math.abs(endHeights.sql - 44) <= 1,
      `mid=${JSON.stringify(midHeights)} end=${JSON.stringify(endHeights)}`,
    );
    check(
      "非激活标签保持较矮",
      Math.abs(endHeights.csharp - 38) <= 1,
      `csharp=${endHeights.csharp}`,
    );
    await evaluate("window.__t.clickTab('csharp')");
    await sleep(450);

    // -------- 4. 右键菜单内容 --------
    await openTabMenu("csharp");
    const menuTexts = await evaluate("window.__t.menuItemTexts()");
    for (const label of ["刷新", "关闭标签", "关闭右侧标签", "固定标签"]) {
      check(`右键菜单包含「${label}」`, menuTexts.some((text) => text.includes(label)), JSON.stringify(menuTexts));
    }
    check("未固定标签显示「固定标签」而非「取消固定」", menuTexts.some((t) => t.includes("固定标签")) && !menuTexts.some((t) => t.includes("取消固定")));
    await screenshot("03-context-menu.png");

    // -------- 5. 固定 / 取消固定 --------
    await evaluate("window.__t.clickMenuItem('固定标签')");
    await sleep(500);
    const afterPin = await evaluate("window.__t.tabs()");
    check("固定后 C# 标签排到首位", afterPin[0]?.key === "csharp", JSON.stringify(afterPin.map((t) => t.key)));
    check("固定标签不显示关闭按钮", afterPin[0]?.hasClose === false);
    await openTabMenu("csharp");
    const pinnedMenu = await evaluate("window.__t.menuItemTexts()");
    check("固定标签右键显示「取消固定」", pinnedMenu.some((t) => t.includes("取消固定")));
    check("固定标签「关闭标签」禁用", (await evaluate("window.__t.menuItemDisabled('关闭标签')")) === true);
    await screenshot("04-pinned-tab.png");

    // 固定标签「关闭右侧标签」应关闭未固定的 SQL
    await evaluate("window.__t.clickMenuItem('关闭右侧标签')");
    await sleep(500);
    const afterCloseRight = await evaluate("window.__t.tabs()");
    check("固定标签可关闭右侧未固定标签", afterCloseRight.length === 1 && afterCloseRight[0].key === "csharp", JSON.stringify(afterCloseRight.map((t) => t.key)));
    check("关闭右侧后固定标签仍激活", afterCloseRight[0]?.active === true);

    // 取消固定
    await openTabMenu("csharp");
    await evaluate("window.__t.clickMenuItem('取消固定')");
    await sleep(500);
    await openTabMenu("csharp");
    const afterUnpinMenu = await evaluate("window.__t.menuItemTexts()");
    check("取消固定后右键显示「固定标签」", afterUnpinMenu.some((t) => t.includes("固定标签")) && !afterUnpinMenu.some((t) => t.includes("取消固定")), JSON.stringify(afterUnpinMenu));
    await evaluate("window.__t.clickOutside()");
    await sleep(200);

    // -------- 6. 重新打开 SQL + 拖拽排序 --------
    await openTool("SQL 转换器");
    await waitFor("window.__t.tabs().length === 2", 15000, "重新打开 SQL 标签");
    check("重新打开后标签顺序 [csharp, sql]", JSON.stringify(await evaluate("window.__t.tabKeys()")) === JSON.stringify(["csharp", "sql"]));
    check("取消固定后标签恢复关闭按钮", (await evaluate("window.__t.tabs()"))[0]?.hasClose === true);

    await evaluate("window.__t.dragStartFrom('sql')");
    await sleep(150);
    await evaluate("window.__t.dragOverTo('csharp', 'left')");
    await sleep(150);
    await evaluate("window.__t.dragDropTo('csharp', 'left')");
    await sleep(500);
    const afterDrag = await evaluate("window.__t.tabKeys()");
    check("拖拽可将 SQL 移动到最前", JSON.stringify(afterDrag) === JSON.stringify(["sql", "csharp"]), JSON.stringify(afterDrag));
    check("拖拽后激活标签不变（SQL）", (await evaluate("window.__t.h1Text()")).includes("SQL 转换器"));

    // -------- 7. 刷新标签（右键菜单）--------
    await evaluate("window.__t.markPanel('sql')");
    check("刷新前 SQL 面板已标记", await evaluate("window.__t.hasMarker('sql')"));
    await openTabMenu("sql");
    await evaluate("window.__t.clickMenuItem('刷新')");
    await sleep(900);
    check("刷新后面板重新挂载（旧 DOM 标记消失）", (await evaluate("window.__t.hasMarker('sql')")) === false);
    check("刷新后标签仍为激活态且 header 正确", (await evaluate("window.__t.h1Text()")).includes("SQL 转换器"));

    // -------- 8. 关闭标签（键盘 Enter 触发关闭按钮）--------
    const closeButtonFocused = await evaluate(
      "window.__t.focusCloseButton('sql')",
    );
    check("关闭按钮可获得键盘焦点", closeButtonFocused === true);
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      text: "\r",
      unmodifiedText: "\r",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await sleep(600);
    const afterClose = await evaluate("window.__t.tabs()");
    check("键盘 Enter 可触发关闭按钮关闭标签", afterClose.length === 1 && afterClose[0].key === "csharp", JSON.stringify(afterClose.map((t) => t.key)));
    check("关闭激活标签后自动激活邻居", afterClose[0]?.active === true);
    check(
      "关闭标签后焦点回到激活标签",
      (await evaluate(
        "document.activeElement && document.activeElement.getAttribute('data-tool-tab')",
      )) === "csharp",
    );

    // 唯一标签不可关闭
    await openTabMenu("csharp");
    check("唯一标签「关闭标签」禁用", (await evaluate("window.__t.menuItemDisabled('关闭标签')")) === true);
    check("唯一标签「关闭右侧标签」禁用", (await evaluate("window.__t.menuItemDisabled('关闭右侧标签')")) === true);
    await evaluate("window.__t.clickOutside()");
    await sleep(300);
    check("点击菜单外部后菜单关闭", (await evaluate("window.__t.menuItems().length")) === 0);

    // -------- 9. 暗色主题截图 --------
    // atomWithStorage 默认 JSON 序列化，因此写入需带引号
    await evaluate("window.localStorage.setItem('theme-mode', JSON.stringify('dark')); true");
    await goto(`${BASE_URL}/csharp-convert`);
    await waitFor(`document.querySelector('[role="tablist"]')`, 60000, "暗色主题标签栏");
    await waitFor(`document.querySelectorAll('.cm-editor').length >= 2`, 60000, "暗色主题编辑器");
    await waitFor(
      `document.documentElement.classList.contains('dark')`,
      10000,
      "暗色主题 class 生效",
    );
    await openTool("SQL 转换器");
    await waitFor("window.__t.tabs().length === 2", 15000, "暗色主题打开第二个标签");
    check("暗色模式已生效", await evaluate("document.documentElement.classList.contains('dark')"));
    await screenshot("05-dark-two-tabs.png");

    // 恢复主题设置
    await evaluate("window.localStorage.removeItem('theme-mode'); true");

    // -------- 10. 控制台错误 --------
    const realErrors = consoleErrors.filter(
      (text) =>
        !/favicon|DevTools|Download the React DevTools|Fast Refresh/i.test(text),
    );
    check(
      "运行期间无控制台错误 / React 异常",
      realErrors.length === 0,
      realErrors.slice(0, 3).join(" || ").slice(0, 400),
    );

    const passed = results.filter((item) => item.ok).length;
    console.log(`\n===== 结果：${passed}/${results.length} 通过，${failed} 失败 =====`);
    if (realErrors.length > 0) {
      console.log("控制台错误列表：");
      for (const item of realErrors.slice(0, 10)) console.log(" - " + item);
    }
  } finally {
    if (cdp) cdp.close();
    try {
      browser.kill();
    } catch {
      // ignore
    }
    await sleep(500);
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }

  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error("E2E 脚本异常:", error);
  process.exitCode = 1;
});
