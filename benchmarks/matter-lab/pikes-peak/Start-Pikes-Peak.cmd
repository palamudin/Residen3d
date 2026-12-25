@echo off
setlocal DisableDelayedExpansion
title Pikes Peak - Residen3d - Local
set "MATTER_LAB_PAGE=%~dp0index.html"
if /i "%~1"=="--dist" set "MATTER_LAB_PAGE=%~dp0dist\index.html"
if not exist "%MATTER_LAB_PAGE%" set "MATTER_LAB_PAGE=%~dp0dist\index.html"
if not exist "%MATTER_LAB_PAGE%" (
  where py >nul 2>nul
  if errorlevel 1 (
    python "%~dp0build.py"
  ) else (
    py -3 "%~dp0build.py"
  )
)
if not exist "%MATTER_LAB_PAGE%" (
  echo Install Python 3.12 and Node 24, then run build.py before starting the drive.
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$bytes=[IO.File]::ReadAllBytes($env:MATTER_LAB_PAGE);" ^
  "$ascii=[Text.Encoding]::ASCII;" ^
  "$nl=[string][char]13+[char]10;" ^
  "$server=$null;" ^
  "foreach ($port in @(8769,0)) {" ^
  "  $server=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$port);" ^
  "  try { $server.ExclusiveAddressUse=$true; $server.Start(); break }" ^
  "  catch { $server.Stop(); if ($port -eq 0) { throw } }" ^
  "}" ^
  "try {" ^
  "  $address='http://127.0.0.1:'+$server.LocalEndpoint.Port+'/';" ^
  "  Write-Host 'Pikes Peak - Surface Shift' -ForegroundColor Green;" ^
  "  Write-Host $address;" ^
  "  Write-Host 'Keep this window open. Press Ctrl+C or close the window to stop.';" ^
  "  if ($env:MATTER_LAB_NO_OPEN -ne '1') {" ^
  "    try { Start-Process -FilePath $address } catch { Write-Host 'Open the address above in your browser.' }" ^
  "  }" ^
  "  while ($true) {" ^
  "    if (-not $server.Pending()) { Start-Sleep -Milliseconds 60; continue }" ^
  "    $client=$server.AcceptTcpClient();" ^
  "    try {" ^
  "      $client.ReceiveTimeout=1250; $client.SendTimeout=4000;" ^
  "      $stream=$client.GetStream();" ^
  "      $buf=New-Object byte[] 16384; $used=0; $headers='';" ^
  "      while ($used -lt $buf.Length) {" ^
  "        $n=$stream.Read($buf,$used,$buf.Length-$used);" ^
  "        if ($n -eq 0) { break }" ^
  "        $used+=$n; $headers=$ascii.GetString($buf,0,$used);" ^
  "        if ($headers.Contains($nl+$nl)) { break }" ^
  "      }" ^
  "      if (-not $headers.Contains($nl+$nl)) { continue }" ^
  "      $first=$headers.Split([char]13)[0];" ^
  "      $status='404 Not Found'; $len=0;" ^
  "      if ($first -cmatch '^(GET|HEAD) /(?:index[.]html)?(?:[?][^ ]*)? HTTP/1[.][01]$') {" ^
  "        $status='200 OK'; $len=$bytes.Length" ^
  "      } elseif ($first -cnotmatch '^(GET|HEAD) ') { $status='405 Method Not Allowed' }" ^
  "      $lines=@(('HTTP/1.1 '+$status),'Content-Type: text/html; charset=utf-8',('Content-Length: '+$len),'X-Content-Type-Options: nosniff','Cross-Origin-Opener-Policy: same-origin','Cross-Origin-Embedder-Policy: require-corp','Cache-Control: no-store','Connection: close','','');" ^
  "      $head=$ascii.GetBytes(($lines -join $nl));" ^
  "      $stream.Write($head,0,$head.Length);" ^
  "      if ($len -gt 0 -and $first.StartsWith('GET ')) { $stream.Write($bytes,0,$len) }" ^
  "    } catch [IO.IOException] { continue }" ^
  "    finally { $client.Dispose() }" ^
  "  }" ^
  "} finally { $server.Stop() }"
if errorlevel 1 (
  echo If PowerShell is unavailable, open "%MATTER_LAB_PAGE%" directly in Chrome or Edge.
  pause
)
endlocal
