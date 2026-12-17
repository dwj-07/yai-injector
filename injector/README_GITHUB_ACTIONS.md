# 用 GitHub Actions 云端编译 yai_injector.dylib（Windows 无 Mac 方案）

> 目标：在 GitHub 免费 macOS runner 上把 `fishhook.c + yai_injector.m` 编译成
> arm64 的 `yai_injector.dylib`，下载后用全能签直接注入（不需要 json/js 配置文件）。

---

## 一、准备（只做一次）

1. 登录 https://github.com
2. 右上角 **+** → **New repository**
   - Repository name 随便填，例如 `yai-injector`
   - 选 **Private**（私有，别公开）
   - 不要勾 "Add README"
   - 点 **Create repository**

---

## 二、上传源码（两种方式任选）

### 方式 A：网页直接上传（最简单，适合只传一次）

1. 打开你新建的仓库页面
2. 点 **Add file** → **Upload files**
3. 把 `injector/` 目录下的这些文件**全部拖进去**（保持目录结构）：
   ```
   fishhook.c
   fishhook.h
   yai_injector.m
   build_injector.sh
   .github/workflows/build.yml
   ```
   > 注意：`.github/workflows/build.yml` 这个隐藏目录也要传，网页上传时点
   > "choose your files" 后可以直接拖整个 `injector` 文件夹，它会保留 `.github` 结构。
4. 底部写个 commit message（如 `init`），点 **Commit changes**

### 方式 B：命令行（如果你装了 git）

```bash
# 在 injector 目录的上级（即 2026-12-15-19-00-24）执行
cd /d/workbuddywork/2026-12-15-19-00-24/injector

git init
git add .
git commit -m "init injector"
git branch -M main
git remote add origin https://github.com/<你的用户名>/yai-injector.git
git push -u origin main
```

---

## 三、触发编译

1. 打开仓库页面，点 **Actions** 标签
2. 点左侧 **Build yai_injector.dylib**
3. 点右侧 **Run workflow** 按钮 → 绿色 **Run workflow**
4. 等 1~3 分钟，工作流跑完（绿色 ✓）

---

## 四、下载产物

1. 进入那次跑完的工作流记录（绿色 ✓ 那一条）
2. 页面底部 **Artifacts** 区，点 **yai_injector_dylib** 下载
3. 解压得到 **`yai_injector.dylib`**

---

## 五、用全能签注入（回到你的主流程）

现在你有了真正的注入器 dylib，全能签只需要注入两个 dylib：

| 文件 | 作用 |
|---|---|
| `yai_injector.dylib` | 过检测注入器（hook `SecKeyRawVerify` 恒返回验签成功） |
| `re/yai_v4_signed.dylib` | 你的插件本体 |

> 不再需要 `gadget.config.json` / `hook_gadget.js`，全能签只认 dylib，正好匹配。

注入 → 重签 → 装到 17.6.1 手机 → 验证三件事：
1. 不闪退
2. "下载正版球球大作战"弹窗消失
3. 进游戏不卡死

---

## 六、如果编译报错

把 Actions 里失败的日志截图/贴给我，我来定位（常见：SDK 版本、架构参数、头文件路径）。
