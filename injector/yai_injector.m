/*
 * yai_injector.m - 注入器 dylib 主体
 * 职责：注入后运行时 hook SecKeyRawVerify（游戏验签检测），恒返回成功。
 * 与 yai_v4_signed.dylib 一起用全能签打包注入，互不干扰。
 *
 * 编译：
 *   xcrun -sdk iphoneos clang -arch arm64 -dynamiclib \
 *     -miphoneos-version-min=12.0 \
 *     fishhook.c yai_injector.m -o yai_injector.dylib \
 *     -framework Security -framework Foundation
 */

#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <dlfcn.h>
#import "fishhook.h"

// 保存原始函数指针（如果后续需要透传）
static OSStatus (*orig_SecKeyRawVerify)(SecKeyRef key, SecPadding padding,
                                        const uint8_t *signedData, size_t signedDataLen,
                                        const uint8_t *sig, size_t sigLen);

// 伪造的验签函数：恒返回 errSecSuccess（0）
static OSStatus fake_SecKeyRawVerify(SecKeyRef key, SecPadding padding,
                                     const uint8_t *signedData, size_t signedDataLen,
                                     const uint8_t *sig, size_t sigLen) {
    // 验签通过 = OSStatus 0
    return errSecSuccess;
}

// 需要 hook 的符号名（去除 Mach-O 前导下划线）
static struct rebinding rebindings[] = {
    {"SecKeyRawVerify", (void *)fake_SecKeyRawVerify, (void **)&orig_SecKeyRawVerify},
};

__attribute__((constructor))
static void yai_injector_init(void) {
    @autoreleasepool {
        // 等 Security.framework 已加载（它被主程序/UnityFramework 依赖，注入时必已加载）
        rebind_symbols(rebindings, sizeof(rebindings) / sizeof(rebindings[0]));

        NSLog(@"[yai_injector] SecKeyRawVerify hooked: orig=%p fake=%p",
              (void *)orig_SecKeyRawVerify, (void *)fake_SecKeyRawVerify);
    }
}
