/*
 * 球球大作战 过检测 hook 脚本 —— 未越狱 iOS 17.6.1 + Frida-Gadget 专用
 *
 * 目标：hook 游戏验签入口 SecKeyRawVerify，让它恒返回验签成功(errSecSuccess=0)，
 *       绕过 "下载正版球球大作战" 弹窗。
 *
 * 关键点：
 *   - 只 hook SecKeyRawVerify（验签），绝不碰 SecKeyRawSign（出站签名，动了会被服务器拒绝）。
 *   - 游戏(UnityFramework)用的是 SecKeyRawVerify；yai 插件自己用的是 SecKeyVerifySignature，
 *     两者是不同的函数，互不干扰。
 *   - 未越狱机上没有越狱检测，所以本脚本不做任何越狱检测 hook。
 *
 * 用法：由 Frida-Gadget 注入后，通过 gadget.config.json 的 interaction.script.path 指向本文件。
 */

'use strict';

var hooked = false;
var hookAttempts = 0;
var MAX_ATTEMPTS = 200; // 最多重试 200 次，约覆盖启动后较长时间

// 伪造的 SecKeyRawVerify：恒返回 errSecSuccess = 0
var fakeSecKeyRawVerify = new NativeCallback(function (key, padding, signedData, signedDataLen, sig, sigLen) {
    // 如需调试，取消下行注释
    // send({ level: 'info', msg: 'SecKeyRawVerify called, returning success' });
    return 0; // errSecSuccess
}, 'int', ['pointer', 'uint', 'pointer', 'ulong', 'pointer', 'ulong']);

function tryHook() {
    if (hooked) return;

    hookAttempts++;
    if (hookAttempts > MAX_ATTEMPTS) {
        // 放弃，避免无限重试
        return;
    }

    try {
        // 用 null 全局查找，避免模块名不匹配（Gadget 里模块名是完整路径）
        var addr = Module.findExportByName(null, 'SecKeyRawVerify');
        if (!addr) {
            addr = Module.findExportByName('Security', 'SecKeyRawVerify');
        }
        if (!addr) {
            // 框架还没加载，稍后重试
            setTimeout(tryHook, 300);
            return;
        }

        Interceptor.replace(addr, fakeSecKeyRawVerify);
        hooked = true;
        send({ level: 'info', msg: '[+] SecKeyRawVerify hooked @ ' + addr + ' (attempt ' + hookAttempts + ')' });
    } catch (e) {
        // 偶发失败（如进程还在早期状态），继续重试
        setTimeout(tryHook, 300);
    }
}

// 启动入口：稍微延迟，等 Security.framework 加载
setTimeout(function () {
    tryHook();
}, 100);
