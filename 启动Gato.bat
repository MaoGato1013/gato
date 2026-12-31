@echo off
chcp 65001 >nul
title Gato · 摄影工作台
cd /d "%~dp0"
if not exist "node\node.exe" (
  echo.
  echo 找不到内置运行时 node\node.exe，请确认软件文件夹完整。
  echo.
  pause
  exit /b 1
)
"node\node.exe" start.mjs
if errorlevel 1 (
  echo.
  echo 启动遇到问题，请把上面的提示截图保存。
  pause
)
