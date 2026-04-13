@echo off
title VideoClipMaster - AI智能剪辑系统
color 0A

echo ================================================
echo    VideoClipMaster - AI智能剪辑系统
echo ================================================
echo.

cd /d "%~dp0"

echo [1/3] 检查依赖...
if not exist "node_modules" (
    echo     正在安装依赖...
    call npm install
    if errorlevel 1 (
        echo     依赖安装失败！
        pause
        exit /b 1
    )
)

echo [2/3] 检查环境变量...
if not exist ".env.local" (
    echo     警告: .env.local 不存在
    echo     正在创建默认配置...
    (
        echo FEISHU_APP_ID=cli_a92e9f3c79f85cd5
        echo FEISHU_APP_SECRET=PyaB89vaX7UFKBU5vQSEFhtzr6Pg6DkK
        echo ANTHROPIC_AUTH_TOKEN=YOUR_API_KEY_HERE
        echo ANTHROPIC_BASE_URL=https://api.minimaxi.com/anthropic
        echo ANTHROPIC_MODEL=MiniMax-M2.7-highspeed
    ) > .env.local
    echo     请编辑 .env.local 填入您的 API Key
    echo.
)

echo [3/3] 启动开发服务器...
echo.
echo ================================================
echo    服务地址: http://localhost:3000
echo    按 Ctrl+C 停止服务
echo ================================================
echo.
echo    Python 流水线已迁移至: pipeline/core/
echo    运行示例:
echo      python pipeline/core/pipeline_controller.py --video your_video.mp4
echo.

npm run dev

pause
