@echo off
rem Fallback launcher (Startup folder). Runs the logon entry point hidden.
start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0boot.ps1"
