// ==UserScript==
// @name         B站首页 UP 主拉黑助手
// @name:en      Bilibili Home Uploader Blocker
// @namespace    local.bilibili-home-blocker
// @version      1.2.0
// @description  在 B 站首页推荐视频卡片上添加「拉黑」按钮：调用 B 站官方接口拉黑 UP 主；解除拉黑请前往 B 站官方黑名单。
// @description:en  Add a block button to uploader rows on the Bilibili homepage. Blocks uploaders through Bilibili's official API; unblocking is left to Bilibili's official blacklist page.
// @author       eft
// @match        https://www.bilibili.com/*
// @match        https://bilibili.com/*
// @run-at       document-idle
// @noframes
// @grant        GM_addStyle
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  // ==================== 基础配置 ====================

  const HOME_PATHS = new Set(['/', '/index.html', '/index.shtml']);
  const HOST_RE = /^(?:www\.)?bilibili\.com$/i;

  if (!HOST_RE.test(location.hostname) || !HOME_PATHS.has(location.pathname)) {
    return;
  }

  const APP = 'bbk';
  const API_MODIFY = 'https://api.bilibili.com/x/relation/modify';
  const ACT_BLOCK = '5';
  const CARD_SELECTOR = '.feed-card';
  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');

  const FONT_FAMILY =
    '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';

  const ERROR_MESSAGES = {
    '-101': '未登录或登录已过期，请重新登录 B 站账号',
    '-102': '账号已被封停，无法执行此操作',
    '-111': '登录校验失败，请刷新页面后重试',
    '-352': '触发 B 站风控，请稍后再试',
    '-412': '请求被 B 站风控拦截，请稍后再试',
    '-400': '请求错误，请稍后重试',
    '22001': '不能对自己执行此操作',
    '22008': '黑名单数量已达上限',
    '22013': '目标账号已注销，无法操作',
    '22015': '触发 B 站风控，请稍后再试',
    '40061': '目标用户不存在',
  };

  const ICONS = {
    slash:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/></svg>',
  };

  // ==================== 样式 ====================

  const CSS = `
:root {
  --bbk-accent: #fb7299;
  --bbk-accent-strong: #f25d8e;
  --bbk-bg: #ffffff;
  --bbk-text: #18191c;
  --bbk-sub: #61666d;
  --bbk-muted: #9499a0;
  --bbk-line: #e3e5e7;
  --bbk-soft: #f6f7f8;
  --bbk-hover: #e3e5e7;
  --bbk-danger-soft: rgba(251, 114, 153, 0.12);
  --bbk-shadow: 0 12px 40px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(0, 0, 0, 0.08);
}
html.bili_dark {
  --bbk-bg: #1e2022;
  --bbk-text: #f1f2f3;
  --bbk-sub: #c9ccd0;
  --bbk-muted: #8f949b;
  --bbk-line: #2f3134;
  --bbk-soft: #232527;
  --bbk-hover: #2f3134;
  --bbk-danger-soft: rgba(251, 114, 153, 0.16);
  --bbk-shadow: 0 16px 48px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35);
}

/* 卡片作者行 */
.bbk-row {
  gap: 6px;
}
.bbk-row > .bili-video-card__info--owner {
  flex: 0 1 auto !important;
  min-width: 0;
}
.bbk-row .bili-video-card__info--author {
  min-width: 0;
}
.bbk-row .bili-video-card__info--date {
  flex: 0 0 auto;
  white-space: nowrap;
}
.bbk-block-btn {
  flex: 0 0 auto;
  margin-left: auto;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 8px;
  border: 1px solid rgba(251, 114, 153, 0.5);
  border-radius: 6px;
  background: rgba(251, 114, 153, 0.06);
  color: var(--bbk-accent-strong);
  font-family: ${FONT_FAMILY};
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.02em;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}
.bbk-block-btn:hover,
.bbk-block-btn:focus-visible {
  background: var(--bbk-accent-strong);
  border-color: var(--bbk-accent-strong);
  color: #fff;
  outline: none;
}
.bbk-block-btn:active:not(:disabled) {
  transform: translateY(1px);
}
html.bili_dark .bbk-block-btn {
  color: #ff8fb4;
  border-color: rgba(255, 143, 180, 0.45);
  background: rgba(251, 114, 153, 0.1);
}
html.bili_dark .bbk-block-btn:hover,
html.bili_dark .bbk-block-btn:focus-visible {
  background: var(--bbk-accent-strong);
  border-color: var(--bbk-accent-strong);
  color: #fff;
}
.bbk-block-btn--blocked,
html.bili_dark .bbk-block-btn--blocked {
  background: transparent;
  border-color: var(--bbk-line);
  color: var(--bbk-muted);
  cursor: default;
}

/* 弹窗 */
.bbk-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.48);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
  animation: bbk-fade-in 0.16s ease both;
}
.bbk-modal {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(440px, 100%);
  max-height: calc(100vh - 40px);
  overflow: hidden;
  border: 1px solid var(--bbk-line);
  border-radius: 16px;
  background: var(--bbk-bg);
  color: var(--bbk-text);
  box-shadow: var(--bbk-shadow);
  font-family: ${FONT_FAMILY};
  font-size: 14px;
  line-height: 1.6;
  text-align: left;
  animation: bbk-pop-in 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.bbk-modal *,
.bbk-modal *::before,
.bbk-modal *::after {
  box-sizing: border-box;
}
.bbk-modal__head {
  position: relative;
  flex: 0 0 auto;
  padding: 24px 56px 0 24px;
}
.bbk-modal__title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.bbk-modal__icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--bbk-danger-soft);
  color: var(--bbk-accent-strong);
}
.bbk-modal__icon svg {
  width: 20px;
  height: 20px;
}
.bbk-modal__title {
  margin: 0;
  padding: 0;
  color: var(--bbk-text);
  font-family: ${FONT_FAMILY};
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0.01em;
}
.bbk-modal__close {
  position: absolute;
  top: 14px;
  right: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--bbk-muted);
  font-family: Arial, sans-serif;
  font-size: 21px;
  font-weight: 400;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.bbk-modal__close:hover {
  background: var(--bbk-soft);
  color: var(--bbk-text);
}
.bbk-modal__close:focus-visible {
  outline: 2px solid var(--bbk-accent);
  outline-offset: 1px;
}
.bbk-modal__close:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.bbk-modal__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 14px 24px 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.bbk-modal__foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  padding: 20px 24px 24px;
}

/* 确认弹窗 */
.bbk-confirm__lead {
  margin: 0 0 8px;
  color: var(--bbk-text);
  font-size: 15px;
  line-height: 1.65;
  word-break: break-word;
}
.bbk-confirm__lead strong {
  color: var(--bbk-accent-strong);
  font-weight: 600;
}
.bbk-confirm__desc {
  margin: 0;
  color: var(--bbk-sub);
  font-size: 13px;
  line-height: 1.7;
}
.bbk-confirm__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bbk-soft);
  color: var(--bbk-sub);
  font-size: 12px;
  line-height: 1.65;
  word-break: break-all;
}
.bbk-form-error {
  margin: 12px 0 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: rgba(241, 76, 76, 0.1);
  color: #e5484d;
  font-size: 12.5px;
  line-height: 1.6;
}
.bbk-form-error[hidden] {
  display: none !important;
}
html.bili_dark .bbk-form-error {
  color: #ff8a8f;
}

/* 按钮 */
.bbk-btn {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 18px;
  border: 1px solid transparent;
  border-radius: 8px;
  font-family: ${FONT_FAMILY};
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease, opacity 0.15s ease, transform 0.15s ease;
}
.bbk-btn:active:not(:disabled) {
  transform: translateY(1px);
}
.bbk-btn:focus-visible {
  outline: 2px solid var(--bbk-accent);
  outline-offset: 2px;
}
.bbk-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.bbk-btn--ghost {
  background: var(--bbk-soft);
  color: var(--bbk-text);
}
.bbk-btn--ghost:hover:not(:disabled) {
  background: var(--bbk-hover);
}
.bbk-btn--accent {
  background: var(--bbk-accent);
  color: #fff;
}
.bbk-btn--accent:hover:not(:disabled) {
  background: var(--bbk-accent-strong);
}
/* 顶部提示 */
.bbk-toast-stack {
  position: fixed;
  top: 22px;
  left: 50%;
  z-index: 2147483600;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 32px);
  transform: translateX(-50%);
  pointer-events: none;
}
.bbk-toast {
  max-width: 100%;
  padding: 9px 16px;
  border-radius: 9px;
  background: rgba(24, 25, 28, 0.93);
  color: #fff;
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.22);
  font-family: ${FONT_FAMILY};
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  word-break: break-word;
  animation: bbk-toast-in 0.2s ease both;
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.bbk-toast[data-type="success"] {
  background: #178a5c;
}
.bbk-toast[data-type="error"] {
  background: #d63d54;
}
.bbk-toast--out {
  opacity: 0;
  transform: translateY(-6px);
}

@keyframes bbk-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes bbk-pop-in {
  from { opacity: 0; transform: translateY(10px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes bbk-toast-in {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 520px) {
  .bbk-overlay {
    padding: 12px;
  }
  .bbk-modal {
    max-height: calc(100vh - 24px);
  }
  .bbk-modal__head {
    padding: 20px 52px 0 20px;
  }
  .bbk-modal__body {
    padding: 12px 20px 0;
  }
  .bbk-modal__foot {
    padding: 16px 20px 20px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .bbk-overlay,
  .bbk-modal,
  .bbk-toast {
    animation: none !important;
  }
  .bbk-block-btn,
  .bbk-btn,
  .bbk-toast {
    transition: none !important;
  }
}
`;

  // ==================== 工具函数 ====================

  /**
   * 创建 DOM 节点。UP 主昵称一律通过 textContent 写入，不拼接 HTML，避免 XSS。
   */
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value == null || value === false) continue;
        if (key === 'class') {
          node.className = value;
        } else if (key === 'text') {
          node.textContent = String(value);
        } else if (key === 'dataset') {
          Object.assign(node.dataset, value);
        } else if (key === 'hidden') {
          node.hidden = Boolean(value);
        } else if (key.startsWith('on') && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else {
          node.setAttribute(key, value === true ? '' : String(value));
        }
      }
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function makeIcon(name) {
    const span = document.createElement('span');
    span.className = 'bbk-icon';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = ICONS[name] || '';
    const svg = span.firstElementChild;
    if (svg) {
      svg.style.display = 'block';
      svg.style.width = '100%';
      svg.style.height = '100%';
    }
    return span;
  }

  function injectStyles() {
    try {
      if (typeof GM_addStyle === 'function') {
        GM_addStyle(CSS);
        return;
      }
    } catch (error) {
      console.warn(`[${APP}] GM_addStyle 调用失败，改用 <style> 注入`, error);
    }
    const style = document.createElement('style');
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function getCsrf() {
    const parts = document.cookie ? document.cookie.split(';') : [];
    for (const rawPart of parts) {
      const part = rawPart.trim();
      const eq = part.indexOf('=');
      if (eq === -1 || part.slice(0, eq) !== 'bili_jct') continue;
      const value = part.slice(eq + 1);
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
    return '';
  }

  // ==================== 当前页面的拉黑状态 ====================

  // 仅记录当前页面内已拉黑的 UP 主，用于更新按钮状态；刷新页面即重置。
  const blocked = new Map();

  // ==================== 顶部提示 ====================

  let toastStack = null;

  function showToast(message, type = 'info', duration = 2800) {
    if (!document.body) return;
    if (!toastStack) {
      toastStack = h('div', {
        class: 'bbk-toast-stack',
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': 'false',
      });
      document.body.appendChild(toastStack);
    }
    const toast = h('div', {
      class: 'bbk-toast',
      dataset: { type },
      role: type === 'error' ? 'alert' : 'status',
      text: message,
    });
    toastStack.appendChild(toast);
    while (toastStack.children.length > 3) {
      toastStack.firstElementChild.remove();
    }
    window.setTimeout(() => {
      toast.classList.add('bbk-toast--out');
      window.setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  // ==================== 通用弹窗 ====================

  let activeModal = null;

  function openModal(modalEl, options = {}) {
    if (activeModal) activeModal.close('replaced');

    const overlay = h('div', { class: 'bbk-overlay' });
    overlay.appendChild(modalEl);

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let closed = false;

    const modal = {
      overlay,
      modalEl,
      close: null,
    };

    function onKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        modal.close('escape');
        return;
      }
      if (event.key !== 'Tab') return;

      const items = [...modalEl.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
        (el) => !el.disabled && el.getClientRects().length > 0
      );
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;

      if (event.shiftKey) {
        if (current === first || !modalEl.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !modalEl.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    }

    modal.close = function close(reason) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKeydown, true);
      overlay.remove();
      if (activeModal === modal) activeModal = null;
      if (previousFocus && previousFocus.isConnected && previousFocus.getClientRects().length > 0) {
        try {
          previousFocus.focus({ preventScroll: true });
        } catch {
          // 忽略焦点恢复失败
        }
      }
      if (typeof options.onClose === 'function') {
        options.onClose(reason);
      }
    };

    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) modal.close('backdrop');
    });

    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKeydown, true);
    activeModal = modal;

    let focusTarget = null;
    if (typeof options.initialFocus === 'function') {
      focusTarget = options.initialFocus();
    } else if (options.initialFocus) {
      focusTarget = options.initialFocus;
    } else {
      focusTarget = modalEl.querySelector(FOCUSABLE_SELECTOR);
    }

    if (focusTarget && typeof focusTarget.focus === 'function') {
      try {
        focusTarget.focus({ preventScroll: true });
      } catch {
        // 忽略聚焦失败
      }
    } else {
      modalEl.tabIndex = -1;
      try {
        modalEl.focus({ preventScroll: true });
      } catch {
        // 忽略聚焦失败
      }
    }

    return modal;
  }

  // ==================== 拉黑 / 取消拉黑接口 ====================

  class ApiError extends Error {
    constructor(message, code) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
    }
  }

  async function requestRelation(uid, act) {
    const csrf = getCsrf();
    if (!csrf) {
      throw new ApiError(ERROR_MESSAGES['-101'], -101);
    }

    let response;
    try {
      response = await fetch(API_MODIFY, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          fid: String(uid),
          act: String(act),
          re_src: '11',
          gaia_source: 'web_main',
          csrf,
        }),
      });
    } catch (error) {
      console.error(`[${APP}] 网络请求失败`, error);
      throw new ApiError('网络异常，请检查网络连接后重试', 'network');
    }

    if (!response.ok) {
      throw new ApiError(`B 站接口返回异常（HTTP ${response.status}），请稍后重试`, response.status);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      console.error(`[${APP}] 接口返回解析失败`, error);
      throw new ApiError('B 站接口返回内容异常，请稍后重试', 'parse');
    }

    if (data && data.code === 0) {
      return { already: false, data };
    }

    // 22120：重复加入黑名单。对用户而言结果一致，按“已在黑名单”处理。
    if (act === ACT_BLOCK && data && data.code === 22120) {
      return { already: true, data };
    }

    const code = data && data.code;
    const fallback =
      data && data.message && data.message !== '0'
        ? data.message
        : `操作失败（错误码 ${code ?? '未知'}）`;
    throw new ApiError(ERROR_MESSAGES[String(code)] || fallback, code);
  }

  // ==================== 卡片识别与增强 ====================

  function findOwnerData(card) {
    const owner = card.querySelector('.bili-video-card__info--owner');
    if (!owner) return null;

    const href = owner.getAttribute('href') || owner.href || '';
    const match = href.match(/space\.bilibili\.com\/(\d+)/i);
    if (!match) return null;

    const uid = match[1];
    const authorEl = owner.querySelector('.bili-video-card__info--author');
    let name = '';
    if (authorEl) {
      name = authorEl.getAttribute('title') || authorEl.textContent || '';
    }
    name = name.replace(/\s+/g, ' ').trim() || `UID ${uid}`;

    const row = owner.closest('.bili-video-card__info--bottom') || owner.parentElement;
    return { uid, name, owner, authorEl, row };
  }

  function syncBlockButton(btn, info) {
    const isBlocked = blocked.has(info.uid);
    const label = isBlocked
      ? `已拉黑 UP 主：${info.name}（如需解除，请前往 B 站黑名单管理）`
      : `拉黑 UP 主：${info.name}`;
    const text = isBlocked ? '已拉黑' : '拉黑';

    if (btn.dataset.bbkUid !== info.uid) btn.dataset.bbkUid = info.uid;
    if (btn.dataset.bbkName !== info.name) btn.dataset.bbkName = info.name;
    if (btn.title !== label) btn.title = label;
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    if (btn.disabled !== isBlocked) btn.disabled = isBlocked;
    if (btn.classList.contains('bbk-block-btn--blocked') !== isBlocked) {
      btn.classList.toggle('bbk-block-btn--blocked', isBlocked);
    }
    if (btn.textContent !== text) btn.textContent = text;
  }

  function createBlockButton(info) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bbk-block-btn';
    syncBlockButton(btn, info);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (btn.disabled) return;
      const uid = btn.dataset.bbkUid || '';
      const name = btn.dataset.bbkName || `UID ${uid}`;
      if (!uid || blocked.has(uid)) return;
      handleBlockClick(uid, name);
    });
    return btn;
  }

  function clearInjectedCard(card) {
    if (card.dataset.bbkUid) delete card.dataset.bbkUid;
    for (const btn of card.querySelectorAll('.bbk-block-btn')) btn.remove();
    for (const row of card.querySelectorAll('.bbk-row')) row.classList.remove('bbk-row');
  }

  function enhanceCard(card) {
    const info = findOwnerData(card);

    // 广告卡、活动卡等没有 UP 主信息的卡片不处理。
    if (!info) {
      clearInjectedCard(card);
      return;
    }

    if (card.dataset.bbkUid !== info.uid) {
      card.dataset.bbkUid = info.uid;
    }

    if (!info.row) return;

    if (!info.row.classList.contains('bbk-row')) info.row.classList.add('bbk-row');

    let btn = null;
    for (const child of info.row.children) {
      if (child.classList.contains('bbk-block-btn')) {
        btn = child;
        break;
      }
    }

    if (!btn) {
      btn = createBlockButton(info);
      info.row.appendChild(btn);
    } else {
      // B 站「换一换」可能复用 DOM，这里同步成当前 UP 主的信息。
      syncBlockButton(btn, info);
    }
  }

  function scanNow() {
    if (!document.body) return;
    for (const card of document.querySelectorAll(CARD_SELECTOR)) {
      enhanceCard(card);
    }
  }

  let scanQueued = false;

  function scheduleScan() {
    if (scanQueued) return;
    scanQueued = true;
    const run = () => {
      scanQueued = false;
      scanNow();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    } else {
      window.setTimeout(run, 16);
    }
  }

  // ==================== 拉黑确认弹窗 ====================

  function handleBlockClick(uid, name) {
    if (!uid || activeModal) return;

    if (blocked.has(uid)) {
      scanNow();
      return;
    }

    if (!getCsrf()) {
      showToast('请先登录 B 站账号，再拉黑 UP 主', 'error', 3200);
      return;
    }

    openBlockConfirmModal(uid, name);
  }

  function openBlockConfirmModal(uid, name) {
    const titleId = `${APP}-confirm-title`;
    const descId = `${APP}-confirm-desc`;

    const errorBox = h('p', { class: 'bbk-form-error', role: 'alert', hidden: true });
    const cancelBtn = h('button', { type: 'button', class: 'bbk-btn bbk-btn--ghost' }, '取消');
    const confirmBtn = h(
      'button',
      { type: 'button', class: 'bbk-btn bbk-btn--accent' },
      '确认拉黑'
    );
    const closeBtn = h(
      'button',
      { type: 'button', class: 'bbk-modal__close', 'aria-label': '关闭' },
      '×'
    );

    const modalEl = h(
      'div',
      {
        class: 'bbk-modal bbk-confirm',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        'aria-describedby': descId,
      },
      h(
        'div',
        { class: 'bbk-modal__head' },
        h(
          'div',
          { class: 'bbk-modal__title-row' },
          h('span', { class: 'bbk-modal__icon' }, makeIcon('slash')),
          h('h2', { class: 'bbk-modal__title', id: titleId }, '拉黑 UP 主')
        ),
        closeBtn
      ),
      h(
        'div',
        { class: 'bbk-modal__body' },
        h(
          'p',
          { class: 'bbk-confirm__lead', id: descId },
          '确定要拉黑 UP 主 ',
          h('strong', {}, `「${name}」`),
          ' 吗？'
        ),
        h(
          'p',
          { class: 'bbk-confirm__desc' },
          '拉黑后，对方将无法关注你、给你发消息或评论，你也将看不到对方的投稿。此操作会同步到你的 B 站账号，手机端同样生效。'
        ),
        h(
          'div',
          { class: 'bbk-confirm__meta' },
          h('span', {}, `UP 主：${name}`),
          h('span', {}, `UID：${uid}`)
        ),
        errorBox
      ),
      h('div', { class: 'bbk-modal__foot' }, cancelBtn, confirmBtn)
    );

    let modal = null;
    let submitting = false;

    function showError(message) {
      errorBox.textContent = message;
      errorBox.hidden = false;
    }

    function resetButtons() {
      submitting = false;
      confirmBtn.disabled = false;
      cancelBtn.disabled = false;
      closeBtn.disabled = false;
      confirmBtn.textContent = '确认拉黑';
    }

    closeBtn.addEventListener('click', () => modal && modal.close('close'));
    cancelBtn.addEventListener('click', () => modal && modal.close('cancel'));

    confirmBtn.addEventListener('click', async () => {
      if (submitting) return;

      if (!getCsrf()) {
        showError('登录状态已失效，请重新登录 B 站账号后再试。');
        return;
      }

      submitting = true;
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      closeBtn.disabled = true;
      confirmBtn.textContent = '拉黑中…';
      errorBox.hidden = true;

      try {
        const result = await requestRelation(uid, ACT_BLOCK);
        blocked.set(uid, { uid, name });
        if (modal) modal.close('done');
        scanNow();
        showToast(
          result.already
            ? `「${name}」已在 B 站黑名单中`
            : `已拉黑「${name}」，刷新首页后生效`,
          'success',
          3400
        );
      } catch (error) {
        const message = error instanceof ApiError ? error.message : '拉黑失败，请稍后重试';
        console.error(`[${APP}] 拉黑失败`, error);

        // 用户可能在等待期间按 Esc / 点击遮罩关闭了弹窗。
        if (!confirmBtn.isConnected) {
          showToast(message, 'error', 4000);
          return;
        }

        resetButtons();
        showError(message);
      }
    });

    modal = openModal(modalEl, {
      initialFocus: () => cancelBtn,
    });
    return modal;
  }

  // ==================== 页面监听与启动 ====================

  function setupObserver() {
    if (typeof MutationObserver !== 'function' || !document.body) return;

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const target = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
        // 弹窗、Toast 自身的 DOM 变化不需要触发卡片扫描。
        if (target && target.closest && target.closest('.bbk-overlay, .bbk-toast-stack')) {
          continue;
        }
        scheduleScan();
        return;
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // 兜底：B 站可能只原地修改属性（例如换一换时复用 DOM），定时轻量扫描一次。
    window.setInterval(() => {
      if (!document.hidden) scanNow();
    }, 1500);
  }

  function init() {
    if (!document.body) return;

    injectStyles();
    setupObserver();

    scanNow();

    window.addEventListener('load', scheduleScan, { once: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleScan();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
