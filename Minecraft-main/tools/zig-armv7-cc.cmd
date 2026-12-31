@echo off
set TOOLCHAIN=D:\loli-src\toolchains\cvi\armv7-eabihf--glibc--stable-2018.11-1
G:\zig\zig.exe cc -target arm-linux-musleabihf -mcpu=cortex_a7 -isystem "%TOOLCHAIN%\arm-buildroot-linux-gnueabihf\sysroot\usr\include" %*
