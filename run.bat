@echo off
cd /d "%~dp0"
echo Starting Gram Panchayat Digital Complaint Portal...
echo Open http://localhost:3000 in your browser.
start "" http://localhost:3000
node --no-warnings server.js
pause
