@echo off
chcp 65001 >nul
title Gato · 放行手机访问
cd /d "%~dp0"

net session >nul 2>&1
if not "%errorlevel%"=="0" (
  echo 需要管理员权限来添加防火墙规则，请在弹出的提示中点击「是」。
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ruleName='Gato · 摄影工作台（手机访问）'; $exe='%~dp0node\node.exe'; if (-not (Test-Path $exe)) { Write-Host '找不到 node\node.exe，请确认软件文件完整。'; exit 1 }; Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue; New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3777-3806 -Program $exe -Profile Private,Public -ErrorAction Stop | Out-Null; Write-Host ''; Write-Host '已放行手机访问（仅限 Gato 的 node.exe，端口 3777-3806）。' -ForegroundColor Green; Write-Host '现在用手机打开 Gato App，在「设置 → 电脑同步」里点「立即同步」即可。'"
echo.
echo 如果仍然打不开：请确认手机和电脑在同一个 Wi-Fi，并检查电脑当前的网络是否为「专用网络」或「公用网络」已放行。
pause
