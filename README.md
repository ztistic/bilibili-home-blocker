# B站首页 UP 主拉黑助手

一个只做一件事的油猴脚本：**在首页拉黑 UP 主**。不做本地视频过滤或隐藏，也不提供拉黑管理或脚本内解除拉黑。

- GitHub：<https://github.com/ztistic/bilibili-home-blocker>
- Greasy Fork：<https://greasyfork.org/zh-CN/scripts/613247>
- 当前版本：**1.2.0**
- 许可证：MIT（见 `LICENSE`）

## 预览

![首页卡片上的「拉黑」按钮](screenshots/home.jpg)

| 拉黑确认弹窗 | 拉黑后的「已拉黑」状态 |
| --- | --- |
| ![拉黑确认弹窗](screenshots/confirm.jpg) | ![拉黑成功后的「已拉黑」状态](screenshots/blocked.jpg) |

## 功能

- 在 B 站首页（`https://www.bilibili.com/`）每张推荐视频卡片的作者行右侧添加一个「拉黑」按钮。
- 点击后弹出确认框，确认时调用 B 站官方接口 `POST /x/relation/modify`（`act=5`）真正拉黑该 UP 主，账号级生效。
- 拉黑后当前页面的卡片保持原样，不刷新、不手动隐藏；对应按钮变为灰色、不可点击的「已拉黑」。刷新首页后，B 站不会再推荐该 UP 主的视频（已实测）。
- 解除拉黑请前往 [B 站官方黑名单](https://account.bilibili.com/account/blacklist)，脚本本身不提供解除拉黑功能。
- 支持 B 站亮色/暗色主题。

## 安装

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）。
2. 打开 Tampermonkey 管理面板 → 添加新脚本。
3. 把 `bilibili-home-blocker.user.js` 的全部内容粘贴进去，保存。
4. 登录 B 站，打开或刷新 `https://www.bilibili.com/`。

也可以直接打开 `bilibili-home-blocker.user.js`，Tampermonkey 通常会识别为可安装的用户脚本。

## 使用

### 拉黑

把鼠标移到首页任意推荐视频的作者行，点击右侧「拉黑」→ 在确认框中点「确认拉黑」。

调用成功后：

- 提示「已拉黑，刷新首页后生效」；
- 当前卡片保留，按钮变为灰色、不可点击的「已拉黑」；
- 刷新首页后，该 UP 主的视频不再出现。

### 解除拉黑

本脚本不提供解除拉黑入口。如需解除，请前往 [B 站官方黑名单](https://account.bilibili.com/account/blacklist)（或在 B 站 App 中管理黑名单）操作。

## 注意事项

- **需要登录 B 站账号**；未登录时点击「拉黑」只会提示先登录。
- 拉黑调用的是 B 站官方接口，会同步到账号（手机端同样生效），不只是本地隐藏。
- 「已拉黑」状态只保留在当前页面，刷新页面后会重置；拉黑关系保存在 B 站账号中，不受影响。
- 仅首页生效；视频页、搜索页、个人空间等页面不会注入按钮。
- 若 B 站修改首页卡片结构或接口，脚本可能需要相应更新。

## 文件

| 文件 | 说明 |
| --- | --- |
| `bilibili-home-blocker.user.js` | 油猴脚本本体 |
| `README.md` | 本说明 |
| `LICENSE` | MIT 许可证 |
| `screenshots/` | 功能预览截图 |

## 更新记录

### 1.2.0

- 移除左下角「拉黑管理」入口、管理弹窗与油猴菜单入口
- 移除脚本内解除拉黑功能，解除拉黑请前往 B 站官方黑名单
- 不再在本地保存拉黑记录，「已拉黑」状态仅在当前页面内保留

## 已验证

- 使用真实登录账号调用官方接口拉黑目标 UP 主，返回 `code: 0`，关系属性变为 `128`（已拉黑）；刷新首页后目标视频消失。
- 本地模拟页覆盖：确认/取消/ESC、接口失败提示与重试、重复拉黑（`22120`）、XSS 昵称转义、DOM 复用、已拉黑按钮（不可点击）、亮/暗色主题。
