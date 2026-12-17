/*
 * 球球大作战 过检测 hook 脚本（iOS 12.6 越狱 + Frida）
 * 目标：hook 游戏验签入口 SecKeyRawVerify，让它恒返回验签成功，
 *       绕过 "下载正版球球大作战" 弹窗，且不碰出站签名 SecKeyRawSign。
 *
 * 用法：
 *   frida -U -n 球球大作战 -l hook.js
 * 或 Frida-Gadget + gadget.config.json 引用本文件。
 */

'use strict';

// Security 框架：SecKeyRawVerify 的函数指针类型
// OSStatus SecKeyRawVerify(SecKeyRef key, SecPadding padding,
//                          const uint8_t *signedData, size_t signedDataLen,
//                          const uint8_t *sig, size_t sigLen);
var SecKeyRawVerify = null;

// 记录原始函数，便于需要时放行
var origSecKeyRawVerify = null;

// hook 后的假函数：恒返回 errSecSuccess = 0
var fakeSecKeyRawVerify = new NativeCallback(function (key, padding, signedData, signedDataLen, sig, sigLen) {
    // 可选：打印一次调用，确认是游戏在验签
    // console.log('[+] SecKeyRawVerify hooked, 返回验签成功');
    return 0; // errSecSuccess
}, 'int', ['pointer', 'uint', 'pointer', 'ulong', 'pointer', 'ulong']);

// 找到 Security.framework 里的 SecKeyRawVerify
function hookVerify() {
    var mod = Module.load('/System/Library/Frameworks/Security.framework/Security');
    if (!mod) {
        console.log('[-] 找不到 Security.framework');
        return false;
    }

    var addr = Module.findExportByName('Security', 'SecKeyRawVerify');
    if (!addr) {
        console.log('[-] 找不到 SecKeyRawVerify 符号');
        return false;
    }

    SecKeyRawVerify = addr;
    console.log('[+] SecKeyRawVerify @ ' + addr);

    try {
        Interceptor.replace(addr, fakeSecKeyRawVerify);
        console.log('[+] SecKeyRawVerify 已 hook，恒返回 errSecSuccess');
        return true;
    } catch (e) {
        console.log('[-] hook 失败: ' + e);
        return false;
    }
}

// 备用方案：用 fishhook 方式（如果 Interceptor.replace 被反检测拦截）
function hookVerifyByPtr() {
    try {
        var p = Module.getExportByName('Security', 'SecKeyRawVerify');
        var natives = Module.enumerateSymbols('Security');
        console.log('[i] Security 符号数: ' + natives.length);
    } catch (e) {
        console.log('[-] ' + e);
    }
}

// 延迟 hook：等游戏把 Security 框架完全加载
function tryHook() {
    var ok = hookVerify();
    if (!ok) {
        // 首次失败可能是框架未加载，稍后重试
        setTimeout(tryHook, 500);
    }
}

// 入口
setTimeout(function () {
    console.log('[*] 球球大作战过检测脚本启动');
    tryHook();
}, 100);
