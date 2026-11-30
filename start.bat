@echo off
rem 一键启动：首次运行自动装依赖，然后起开发服务器并打开浏览器
cd /d "%~dp0"
if not exist node_modules (
  echo 首次运行，安装依赖中...
  call npm install || goto :fail
)
start "" http://localhost:5173/
npx vite --open
goto :eof
:fail
echo npm install 失败，请检查 Node.js 是否已安装。
pause
