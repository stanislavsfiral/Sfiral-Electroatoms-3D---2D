@echo off
cd /d "%~dp0"
chcp 65001 >nul
echo Запуск локального сервера Сфиралиум на http://localhost:8080 ...
start "" http://localhost:8080
python -m http.server 8080
pause
