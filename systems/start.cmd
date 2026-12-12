@echo off
cd /d "%~dp0"
echo GlossQuote Studio  http://127.0.0.1:4178/
echo Leave this window open while using the preview. Ctrl+C stops it.
node server.mjs
if errorlevel 1 pause
