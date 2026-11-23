@echo off
REM Windows helper: double-click to create the tables and load the demo data
cd /d "%~dp0.."
node database\seed.mjs
pause
