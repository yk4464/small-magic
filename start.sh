#!/bin/sh
# 一键启动：首次运行自动装依赖，然后起开发服务器并打开浏览器
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
npx vite --open
