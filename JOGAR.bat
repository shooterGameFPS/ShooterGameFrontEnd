@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Shooter Game - iniciar o jogo

rem ==========================================================================
rem  Clique duas vezes para jogar. Este arquivo:
rem   1. instala Git, Node.js e Java JDK se faltarem (via winget);
rem   2. baixa ou atualiza o servidor (shootergame) e o site (ShooterGameFrontEnd);
rem   3. abre o servidor e o site em duas janelas e abre o jogo no navegador.
rem  Pode ficar na Area de Trabalho ou dentro da pasta ShooterGameFrontEnd.
rem ==========================================================================

set "BRANCH=claude/amazing-newton-1ljt5y"
set "BACK_URL=https://github.com/shooterGameFPS/shootergame.git"
set "FRONT_URL=https://github.com/shooterGameFPS/ShooterGameFrontEnd.git"

set "HERE=%~dp0"
if "%HERE:~-1%"=="\" set "HERE=%HERE:~0,-1%"
if exist "%HERE%\package.json" goto :inside_front
set "BASE=%HERE%"
set "FRONT=%HERE%\ShooterGameFrontEnd"
goto :paths_done
:inside_front
set "FRONT=%HERE%"
for %%a in ("%HERE%\..") do set "BASE=%%~fa"
:paths_done
set "BACK=%BASE%\shootergame"

echo.
echo  ===============================================
echo    SHOOTER GAME - preparando o jogo
echo  ===============================================
echo.

rem ---------- 1. Programas necessarios ----------
call :ensure git "Git.Git" "C:\Program Files\Git\cmd" || goto :fail
call :ensure node "OpenJS.NodeJS.LTS" "C:\Program Files\nodejs" || goto :fail
call :ensure_jdk || goto :fail
where curl >nul 2>nul || (echo [ERRO] curl nao encontrado. Atualize o Windows 10/11. & goto :fail)

rem ---------- 2. Codigo do jogo ----------
call :repo "%BACK%" "%BACK_URL%" || goto :fail
call :repo "%FRONT%" "%FRONT_URL%" || goto :fail

rem Usa sempre a versao mais nova deste arquivo, que vem junto com o site.
if /i "%FRONT%"=="%HERE%" goto :self_ok
if not exist "%FRONT%\JOGAR.bat" goto :self_ok
fc /b "%~f0" "%FRONT%\JOGAR.bat" >nul 2>nul && goto :self_ok
echo [..] Usando a versao atualizada do JOGAR.bat ...
"%FRONT%\JOGAR.bat"
exit /b
:self_ok

echo [..] Instalando dependencias do site (a primeira vez demora um pouco)...
pushd "%FRONT%"
call npm install --no-audit --no-fund
if errorlevel 1 (
  popd
  echo [ERRO] Falha no npm install.
  goto :fail
)
popd
echo [ok] Dependencias do site prontas.
echo.

rem ---------- 3. Servidor (porta 8080) ----------
call :up 8080
if not errorlevel 1 (
  echo [ok] O servidor ja estava rodando.
  goto :back_ok
)
start "Servidor do jogo - NAO FECHE" /d "%BACK%" cmd /k "mvnw.cmd spring-boot:run"
echo [..] Iniciando o servidor. Na primeira vez ele baixa bibliotecas e pode levar varios minutos...
set /a TRIES=0
:wait_back
call :up 8080
if not errorlevel 1 goto :back_ok
set /a TRIES+=1
if !TRIES! GEQ 200 (
  echo [ERRO] O servidor nao iniciou. Veja a janela "Servidor do jogo" para o motivo.
  goto :fail
)
timeout /t 3 /nobreak >nul
goto :wait_back
:back_ok
echo [ok] Servidor rodando na porta 8080.

rem ---------- 4. Site (porta 3000) ----------
call :up 3000
if not errorlevel 1 (
  echo [ok] O site ja estava rodando.
  goto :front_ok
)
start "Site do jogo - NAO FECHE" /d "%FRONT%" cmd /k "npm run dev"
echo [..] Iniciando o site...
set /a TRIES=0
:wait_front
call :up 3000
if not errorlevel 1 goto :front_ok
set /a TRIES+=1
if !TRIES! GEQ 100 (
  echo [ERRO] O site nao iniciou. Veja a janela "Site do jogo" para o motivo.
  goto :fail
)
timeout /t 3 /nobreak >nul
goto :wait_front
:front_ok
echo [ok] Site rodando na porta 3000.

start "" "http://localhost:3000"

echo.
echo  ===============================================
echo    PRONTO - o jogo abriu no navegador:
echo      http://localhost:3000
echo.
echo    Para outro PC da mesma rede jogar junto, abra nele:
for /f "tokens=2 delims=:" %%i in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%j in ("%%i") do echo      http://%%j:3000
echo.
echo    Para encerrar o jogo, feche as janelas
echo    "Servidor do jogo" e "Site do jogo".
echo  ===============================================
echo.
pause
exit /b 0

:fail
echo.
echo  Algo deu errado. Leia a mensagem acima, corrija e rode este arquivo de novo.
echo.
pause
exit /b 1

rem ==========================================================================
rem  Sub-rotinas
rem ==========================================================================

rem :ensure <comando> <id do winget> <pasta onde o instalador coloca o comando>
:ensure
where %1 >nul 2>nul && (echo [ok] %1 encontrado. & exit /b 0)
if exist "%~3\%1.exe" goto :ensure_path
echo [..] Instalando %1 ...
winget install --id %~2 -e --silent --accept-package-agreements --accept-source-agreements
if exist "%~3\%1.exe" goto :ensure_path
where %1 >nul 2>nul && exit /b 0
echo [ERRO] Nao consegui instalar %1. Instale manualmente e rode este arquivo de novo.
exit /b 1
:ensure_path
set "PATH=%~3;!PATH!"
echo [ok] %1 encontrado.
exit /b 0

rem Encontra (ou instala) um Java JDK 17+ e aponta JAVA_HOME para ele.
:ensure_jdk
call :find_javac
if defined JAVAC goto :jdk_ok
echo [..] Instalando o Java JDK 21 ...
winget install --id EclipseAdoptium.Temurin.21.JDK -e --silent --accept-package-agreements --accept-source-agreements
call :find_javac
if defined JAVAC goto :jdk_ok
echo [ERRO] Nao encontrei um Java JDK 17 ou mais novo. Instale o "Temurin 21 JDK" em adoptium.net e rode este arquivo de novo.
exit /b 1
:jdk_ok
set "JAVA_HOME=!JDKHOME!"
set "PATH=!JAVA_HOME!\bin;!PATH!"
echo [ok] Java JDK: !JAVA_HOME!
exit /b 0

:find_javac
set "JAVAC="
set "JDKHOME="
if defined JAVA_HOME call :try_javac "%JAVA_HOME%\bin\javac.exe"
for /f "delims=" %%i in ('where javac 2^>nul') do call :try_javac "%%i"
for /d %%d in ("C:\Program Files\Eclipse Adoptium\jdk-*" "C:\Program Files\Java\jdk*" "C:\Program Files\Microsoft\jdk-*") do call :try_javac "%%~d\bin\javac.exe"
exit /b 0

rem Aceita o javac se for da versao 17 ou mais nova (o servidor precisa disso) e descobre a pasta
rem real do JDK perguntando ao proprio Java: o javac achado pode ser so um atalho (ex.: a pasta
rem "Common Files\Oracle\Java\javapath"), que nao serve como JAVA_HOME.
:try_javac
if defined JAVAC exit /b 0
if not exist "%~1" exit /b 0
set "JV="
set "JMAJ="
for /f "tokens=2" %%v in ('call "%~1" -version 2^>^&1') do set "JV=%%v"
if not defined JV exit /b 0
for /f "delims=." %%m in ("!JV!") do set "JMAJ=%%m"
if not defined JMAJ exit /b 0
if !JMAJ! LSS 17 exit /b 0
if not exist "%~dp1java.exe" exit /b 0
set "CAND="
for /f "tokens=2 delims==" %%h in ('call "%~dp1java.exe" -XshowSettings:properties -version 2^>^&1 ^| findstr /c:"java.home"') do set "CAND=%%h"
if not defined CAND exit /b 0
for /f "tokens=*" %%t in ("!CAND!") do set "CAND=%%t"
if not exist "!CAND!\bin\java.exe" exit /b 0
if not exist "!CAND!\bin\javac.exe" exit /b 0
set "JAVAC=%~1"
set "JDKHOME=!CAND!"
exit /b 0

rem :repo <pasta> <url>  -- clona na branch do jogo ou atualiza.
:repo
if exist "%~1\.git" goto :repo_update
echo [..] Baixando %~nx1 ...
git clone -b %BRANCH% "%~2" "%~1"
if errorlevel 1 (
  echo [ERRO] Nao consegui baixar %~nx1. Confira a internet e o login do GitHub.
  exit /b 1
)
echo [ok] %~nx1 baixado.
exit /b 0
:repo_update
echo [..] Atualizando %~nx1 ...
git -C "%~1" fetch origin %BRANCH%
git -C "%~1" checkout %BRANCH%
git -C "%~1" pull --ff-only origin %BRANCH%
if errorlevel 1 echo [aviso] Nao consegui atualizar %~nx1. Vou usar a versao que ja esta no PC.
echo [ok] %~nx1 pronto.
exit /b 0

rem :up <porta>  -- errorlevel 0 se algo responde em http://localhost:<porta>
:up
curl -s -o nul -m 2 "http://localhost:%1/" >nul 2>nul
exit /b %errorlevel%
