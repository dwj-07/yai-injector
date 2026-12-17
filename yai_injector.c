/*
 * yai_injector.c - 注入器 dylib 主体（纯 C，arm64 inline hook，零 iOS SDK 依赖）
 *
 * 职责：注入后运行时 hook SecKeyRawVerify（游戏验签检测），恒返回成功。
 * 与 yai_v4_signed.dylib 一起用全能签打包注入，互不干扰。
 *
 * 关键设计（相比 fishhook 版的优势）：
 *   - 完全不用 mach-o/Security/Foundation 等 iOS 框架头文件，只依赖
 *     <dlfcn.h> <sys/mman.h> <stdint.h> <string.h> <unistd.h>，零 iOS SDK 头文件。
 *   - 用 arm64 标准 inline hook：在目标函数入口写一条 b 指令（无条件跳转），
 *     跳转到我们的 fake 函数。原函数开头 4 字节先备份，fake 里可选透传。
 *   - 通过 dlsym 拿 SecKeyRawVerify 真实地址，mprotect 改页保护后写跳转。
 *   - 指令缓存刷新用 libSystem 的 sys_icache_invalidate（iOS 上
 *     __builtin___clear_cache 会引用不存在的符号 ___clear_cache 导致链接失败）。
 *
 * 编译（macOS + Xcode）：
 *   bash build_injector.sh
 */

#include <dlfcn.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>

typedef int32_t OSStatus;

/* libSystem 提供的指令缓存刷新（无需额外链接，dylib 默认链接 libSystem） */
extern void sys_icache_invalidate(void *start, size_t len);

/* SecKeyRawVerify 真实签名（SecKeyRef 在 arm64 上是指针）
 * OSStatus SecKeyRawVerify(SecKeyRef key, SecPadding padding,
 *                          const uint8_t *signedData, size_t signedDataLen,
 *                          const uint8_t *sig, size_t sigLen);
 */
typedef int32_t (*sec_key_raw_verify_fn)(void *key,
                                         uint32_t padding,
                                         const uint8_t *signedData,
                                         size_t signedDataLen,
                                         const uint8_t *sig,
                                         size_t sigLen);

/* ---- arm64 inline hook ----
 * 在 target 入口写一条 "b <imm26>" 无条件跳转到 fake。
 * arm64 B 指令编码：0x14000000 | (imm26 & 0x03FFFFFF)
 * imm26 = (fake - target) / 4（PC 相对，按 4 字节对齐）。
 */
static int arm64_hook(void *target, void *fake) {
    intptr_t target_addr = (intptr_t)target;
    intptr_t fake_addr   = (intptr_t)fake;
    intptr_t offset      = (fake_addr - target_addr) / 4;

    /* b 指令跳转范围 ±128MB，超出无法编码 */
    if (offset > 0x03FFFFFF || offset < -0x02000000) {
        return -1;
    }

    uint32_t insn = 0x14000000 | (uint32_t)(offset & 0x03FFFFFF);

    /* 对齐到页边界，把 target 所在页改为可写+可执行 */
    uintptr_t page_start = target_addr & ~(uintptr_t)(getpagesize() - 1);
    uintptr_t page_end   = (target_addr + sizeof(uint32_t) + getpagesize() - 1)
                           & ~(uintptr_t)(getpagesize() - 1);
    if (mprotect((void *)page_start, page_end - page_start,
                 PROT_READ | PROT_WRITE | PROT_EXEC) != 0) {
        return -1;
    }

    /* 写入跳转指令 */
    *(volatile uint32_t *)target = insn;
    sys_icache_invalidate((void *)target, 4);

    return 0;
}

/* 伪造的验签函数：恒返回 errSecSuccess（0） */
static int32_t fake_SecKeyRawVerify(void *key,
                                    uint32_t padding,
                                    const uint8_t *signedData,
                                    size_t signedDataLen,
                                    const uint8_t *sig,
                                    size_t sigLen) {
    (void)key; (void)padding;
    (void)signedData; (void)signedDataLen;
    (void)sig; (void)sigLen;
    return 0; /* errSecSuccess */
}

static sec_key_raw_verify_fn g_orig = NULL;

__attribute__((constructor))
static void yai_injector_init(void) {
    /* 1. 拿真实函数地址 */
    void *sec = dlopen("/System/Library/Frameworks/Security.framework/Security",
                       RTLD_NOW);
    if (!sec) {
        sec = dlopen("/System/Library/Frameworks/Security.framework/Security", RTLD_LAZY);
    }
    if (sec) {
        g_orig = (sec_key_raw_verify_fn)dlsym(sec, "SecKeyRawVerify");
    }
    if (!g_orig) {
        /* 兜底：直接在主进程全局符号里找 */
        g_orig = (sec_key_raw_verify_fn)dlsym(RTLD_DEFAULT, "SecKeyRawVerify");
    }

    if (!g_orig) {
        fprintf(stderr, "[yai_injector] SecKeyRawVerify NOT FOUND\n");
        return;
    }

    /* 2. inline hook */
    int rc = arm64_hook((void *)g_orig, (void *)fake_SecKeyRawVerify);
    if (rc == 0) {
        fprintf(stderr, "[yai_injector] SecKeyRawVerify hooked: %p -> %p\n",
                (void *)g_orig, (void *)fake_SecKeyRawVerify);
    } else {
        fprintf(stderr, "[yai_injector] hook FAILED rc=%d (range=%p..%p)\n",
                rc, (void *)g_orig, (void *)fake_SecKeyRawVerify);
    }
}
