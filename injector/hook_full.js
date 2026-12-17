/*
 * 球球大作战 过检测 hook 脚本（iOS 12.6 越狱 + Frida）
 * 覆盖两类检测：
 *   1) 验签/篡改检测 —— hook SecKeyRawVerify 恒返回成功（绕过"下载正版"弹窗）
 *   2) 越狱检测 —— hook 常见越狱检测 API（防止启动秒退）
 *
 * 用法：
 *   frida -U -n 球球大作战 -l hook.js
 *   （进程名见 frida-ps -U，可能是 balls）
 */

'use strict';

var done = false;

function hookSecKey() {
    try {
        var p = Module.findExportByName('Security', 'SecKeyRawVerify');
        if (!p) return false;

        var fake = new NativeCallback(function () {
            return 0; // errSecSuccess
        }, 'int', ['pointer', 'uint', 'pointer', 'ulong', 'pointer', 'ulong']);

        Interceptor.replace(p, fake);
        console.log('[+] SecKeyRawVerify hooked');
        return true;
    } catch (e) {
        return false;
    }
}

// 越狱检测常用 hook 点
function hookJailbreakDetection() {
    var targets = [
        ['/usr/lib/libc.dylib', 'fork'],
        ['/usr/lib/libc.dylib', 'system'],
        ['/usr/lib/libc.dylib', 'popen'],
        ['/usr/lib/system/libdyld.dylib', 'dladdr'],
    ];

    try {
        // 1. 屏蔽文件存在性检测（常见越狱文件/路径）
        var access = Module.findExportByName('/usr/lib/libc.dylib', 'access');
        if (access) {
            Interceptor.replace(access, new NativeCallback(function (path) {
                var p = path.readUtf8String();
                var jb = ['/Applications/Cydia.app', '/bin/bash', '/usr/sbin/sshd',
                          '/usr/bin/ssh', '/etc/apt', '/private/var/lib/apt',
                          'MobileSubstrate', 'frida', 'CydiaSubstrate', '/Library/MobileSubstrate'];
                for (var i = 0; i < jb.length; i++) {
                    if (p.indexOf(jb[i]) !== -1) {
                        return -1; // 假装不存在
                    }
                }
                // 放行原逻辑
                var orig = new NativeFunction(access, 'int', ['pointer', 'int']);
                return orig(path, 0);
            }, 'int', ['pointer', 'int']));
            console.log('[+] access() 越狱路径检测已屏蔽');
        }

        // 2. 屏蔽文件打开检测
        var fopen = Module.findExportByName('/usr/lib/libc.dylib', 'fopen');
        if (fopen) {
            Interceptor.attach(fopen, {
                onEnter: function (args) {
                    var p = args[0].readUtf8String();
                    this.isJB = /Cydia|MobileSubstrate|frida|sshd|\.cydia/i.test(p);
                },
                onLeave: function (retval) {
                    if (this.isJB) retval.replace(ptr(0)); // 返回 NULL 假装打开失败
                }
            });
            console.log('[+] fopen() 越狱检测已屏蔽');
        }
    } catch (e) {
        console.log('[-] 越狱检测 hook 部分失败: ' + e);
    }
}

function main() {
    if (done) return;
    done = true;
    console.log('[*] 球球大作战过检测脚本启动');

    // 验签检测
    var ok = hookSecKey();
    if (!ok) {
        console.log('[!] SecKeyRawVerify 未 hook，稍后重试');
        setTimeout(hookSecKey, 800);
    }

    // 越狱检测
    hookJailbreakDetection();
}

// 等应用初始化后再 hook（避免过早 hook 被覆盖）
setTimeout(main, 200);
setTimeout(main, 1000);
