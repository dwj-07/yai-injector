# 球球大作战 未越狱 iOS 17.6.1 过检测 —— Frida-Gadget 注入方案

## 目标
在未越狱 iOS 17.6.1 上，通过全能签把 Frida-Gadget + yai 插件注入 IPA，
运行时 hook `SecKeyRawVerify` 让游戏验签恒通过，绕过"下载正版球球大作战"弹窗。

## 原理一句话
不编译任何代码，直接用官方预编译的 `FridaGadget.dylib`（现成 arm64 二进制），
配一个 `gadget.config.json` 指向 `hook_gadget.js`，全能签注入重签即可。

---

## 一、需要准备的文件（下载 + 已有）

### 1. 下载 Frida-Gadget（官方预编译，无需编译）
- 打开 Frida 官方 release 页：
  `https://github.com/frida/frida/releases`
- 找最新版（如 16.x），下载文件名包含 `ios-arm64` 的 gadget 包，
  形如：`frida-gadget-16.x.x-ios-arm64.dylib.xz`
- 解压 `.xz`，得到 `FridaGadget.dylib`（这就是现成的 arm64 dylib）。

> 注意：iOS 17.6.1 是 arm64（不是 arm64e），所以选 `ios-arm64` 版，不要选 `ios-arm64e`。

### 2. 已有的文件（本目录下）
- `injector/hook_gadget.js` —— hook 脚本（已写好）
- `injector/gadget.config.json` —— Gadget 配置（已写好）
- `re/yai_v4_signed.dylib` —— 你的 yai 插件本体（82.6MB）
- `ipa/balls_patched.ipa` —— 已解包的 IPA（或直接用它重签）

---

## 二、正确命名（关键，命名错 Gadget 不生效）

Frida-Gadget 的 dylib 文件**必须**命名成主程序同名的 `.dylib`，放在 app 的
Frameworks 目录里，它才会自动加载。

主程序叫 `balls`，所以：

```
Payload/balls.app/Frameworks/FridaGadget.dylib   ← 下载来的 gadget，重命名成这个？
```

**不对。正确规则是：**

Gadget 的加载方式有三种，用**方式一（自动加载，最省事）**：

### 方式一：作为主程序的一个依赖 dylib（推荐）
把 gadget 命名为 `FridaGadget.dylib`，放到：
```
Payload/balls.app/Frameworks/FridaGadget.dylib
```
然后在主程序 `balls` 的 Mach-O 里，把 `LC_LOAD_DYLIB` 指向
`@executable_path/Frameworks/FridaGadget.dylib`。

→ 这一步**全能签的"注入 dylib"功能会自动帮你做**（它就是把 dylib 塞进 Frameworks 并加依赖），
   所以理论上你只需要：把 `FridaGadget.dylib` 和 `yai_v4_signed.dylib` 两个文件，
   通过全能签的"注入 dylib"界面添加上去即可。

### 方式二：Frida 官方推荐的 gadget 命名（当方式一不生效时用）
Frida 官方对 iOS 的 gadget 有特殊约定：命名为 `FridaGadget.dylib` 放在 app 根目录，
并在主程序加 `LC_LOAD_DYLIB` 依赖 `@executable_path/FridaGadget.dylib`。
全能签通常也支持"放在 app 根目录"的注入方式。

**结论**：具体放哪个位置，以全能签的"dylib 注入"功能提示为准——它让你选 dylib 时，
选 `FridaGadget.dylib` 和 `yai_v4_signed.dylib` 两个文件即可，位置交给全能签处理。

---

## 三、gadget.config.json 怎么放

`gadget.config.json` 必须和 `FridaGadget.dylib` 放在**同一个目录**，
且 `hook_gadget.js` 也放在同一目录。

即最终 app 里应是这样（以 Frameworks 目录为例）：
```
Payload/balls.app/Frameworks/
├── FridaGadget.dylib          ← gadget
├── gadget.config.json         ← 配置，path 指向 hook_gadget.js
├── hook_gadget.js             ← hook 脚本
└── (yai_v4_signed.dylib 也可能在这里，或全能签指定位置)
```

`gadget.config.json` 内容（已写好，path 用相对路径）：
```json
{
  "interaction": {
    "type": "script",
    "path": "hook_gadget.js",
    "on_change": "reload"
  }
}
```

> 为什么 path 用相对路径 `hook_gadget.js`：Gadget 会相对自身所在目录解析脚本路径，
> 所以只要三个文件在同一目录，相对路径最稳，不依赖 app 安装后的绝对路径变化。

---

## 四、全能签操作步骤

1. 打开全能签，导入 IPA（用 `ipa/balls_patched.ipa` 或原版 IPA）。
2. 找到"注入 dylib"功能，添加两个 dylib：
   - `re/yai_v4_signed.dylib`
   - `FridaGadget.dylib`（下载解压后那个）
3. 把 `gadget.config.json` 和 `hook_gadget.js` 两个文件也放进 app（全能签如果支持"添加额外文件"就用它；不支持的话，需要手动把它们放进 IPA 的对应目录再打包）。
4. 用你的 Apple ID / 证书签名重签。
5. 安装到 iOS 17.6.1 手机。

---

## 五、如果全能签不支持"添加额外文件"

如果全能签只能注入 dylib、不能塞 `gadget.config.json` 和 `hook_gadget.js`，
那就手动操作一次 IPA：

1. 解包 IPA：
   ```
   unzip balls_patched.ipa -d ipa_extract
   ```
2. 把三个文件放进 app 目录：
   ```
   cp FridaGadget.dylib        ipa_extract/Payload/balls.app/Frameworks/
   cp gadget.config.json       ipa_extract/Payload/balls.app/Frameworks/
   cp hook_gadget.js           ipa_extract/Payload/balls.app/Frameworks/
   ```
   （如果 Frameworks 目录不存在就 `mkdir` 一个）
3. 重新打包：
   ```
   cd ipa_extract && zip -ry ../balls_gadget.ipa Payload/
   ```
4. 再用全能签对 `balls_gadget.ipa` 重签 + 注入 `yai_v4_signed.dylib`。

---

## 六、上机验证三件事
1. 不闪退（UnityFramework 已恢复原版，不再 patch 它）。
2. "下载正版球球大作战"弹窗消失。
3. 进游戏不卡死。

---

## 七、排查要点
- 如果 Gadget 没生效（脚本没跑）：
  → 检查 dylib 命名是否叫 `FridaGadget.dylib`、是否 arm64（不是 arm64e）、
    主程序是否加了 `LC_LOAD_DYLIB` 依赖（全能签注入时应该自动加）。
- 如果 Gadget 生效但 hook 没成功：
  → 看设备日志里的 `send` 输出（脚本里有 `[+] SecKeyRawVerify hooked` 会通过 send 输出）。
- 如果闪退：
  → 确认没有误注入 arm64e 版 gadget；确认 UnityFramework 还是原版未改。
