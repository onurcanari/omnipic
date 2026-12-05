@echo off
rem Omnipic: keeps this folder up to date with GitHub.
rem Leave this window open. Every 20 seconds it pulls the latest changes;
rem the extension notices the new files and reloads itself.
setlocal EnableDelayedExpansion
cd /d "%~dp0\.."
title Omnipic otomatik guncelleme
where git >nul 2>&1 || (echo Git bulunamadi. https://git-scm.com adresinden kurup tekrar dene. & pause & exit /b 1)
echo Omnipic klasoru: %cd%
echo Bu pencere acik kaldikca yeni duzeltmeler otomatik gelir. Durdurmak icin pencereyi kapat.
:loop
for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
git fetch --quiet origin !BRANCH!
for /f "delims=" %%a in ('git rev-parse HEAD') do set "LOCAL=%%a"
for /f "delims=" %%a in ('git rev-parse origin/!BRANCH!') do set "REMOTE=%%a"
if not "!LOCAL!"=="!REMOTE!" (
  git merge --ff-only --quiet origin/!BRANCH!
  if !errorlevel! equ 0 (
    echo [!time:~0,8!] Guncellendi:
    git log -1 --format="   %%s"
  ) else (
    echo Yerel degisiklik var, otomatik guncellenemedi. Klasorde "git status" ile kontrol et.
  )
)
timeout /t 20 /nobreak >nul
goto loop
