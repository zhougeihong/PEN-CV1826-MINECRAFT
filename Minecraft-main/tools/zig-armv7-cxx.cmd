@echo off
setlocal EnableExtensions EnableDelayedExpansion
set TOOLCHAIN=D:\loli-src\toolchains\cvi\armv7-eabihf--glibc--stable-2018.11-1
set "ARGS="
:next
if "%~1"=="" goto run
if /I not "%~1"=="-fno-gnu-unique" if /I not "%~1"=="-stdlib=libstdc++" set "ARGS=!ARGS! "%~1""
shift
goto next
:run
G:\zig\zig.exe c++ -target arm-linux-gnueabihf -mcpu=cortex_a7 -nostdinc++ -isystem "%TOOLCHAIN%\arm-buildroot-linux-gnueabihf\include\c++\7.3.0" -isystem "%TOOLCHAIN%\arm-buildroot-linux-gnueabihf\include\c++\7.3.0\arm-buildroot-linux-gnueabihf" -isystem "%TOOLCHAIN%\arm-buildroot-linux-gnueabihf\include\c++\7.3.0\backward" -std=c++17 !ARGS!
exit /b %ERRORLEVEL%
