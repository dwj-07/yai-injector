#!/bin/bash
# build_injector.sh - 在 macOS 上编译注入器 dylib
# 用法：bash build_injector.sh  （需 macOS + Xcode Command Line Tools）
set -e

cd "$(dirname "$0")"

SDK=$(xcrun --sdk iphoneos --show-sdk-path 2>/dev/null || true)
if [ -z "$SDK" ]; then
    echo "[!] 未找到 iOS SDK，请确认已安装 Xcode"
    exit 1
fi

echo "[*] 编译注入器 dylib (arm64) ..."
xcrun -sdk iphoneos clang \
    -arch arm64 \
    -dynamiclib \
    -miphoneos-version-min=12.0 \
    -isysroot "$SDK" \
    -fobjc-arc \
    fishhook.c yai_injector.m \
    -o yai_injector.dylib \
    -framework Security \
    -framework Foundation

echo "[*] 完成，产物：yai_injector.dylib"
ls -la yai_injector.dylib
echo ""
echo "[*] 验证架构与依赖："
xcrun -sdk iphoneos otool -hv yai_injector.dylib
xcrun -sdk iphoneos otool -L yai_injector.dylib
