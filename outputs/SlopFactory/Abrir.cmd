@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $url='http://127.0.0.1:48267'; function Get-Ready { try { (New-Object Net.WebClient).DownloadString($url+'/ready') } catch { '' } }; function Test-SlopFactoryReady { (Get-Ready) -eq 'slop-factory-01' }; if((Get-Ready) -eq 'mission-control-01'){throw 'Sigue activa la version anterior. Cierra su ventana, espera unos minutos a que se detenga y vuelve a abrir Slop Factory.'}; if(-not (Test-SlopFactoryReady)){ $node=(Get-Command node.exe).Source; Start-Process -FilePath $node -WorkingDirectory (Get-Location).Path -ArgumentList 'server.mjs','--desktop' -WindowStyle Hidden; for($i=0;$i -lt 20;$i++){Start-Sleep -Milliseconds 300; if(Test-SlopFactoryReady){break}} }; if(-not (Test-SlopFactoryReady)){throw 'No se pudo iniciar Slop Factory'}; $edge=Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'; if(Test-Path $edge){ Start-Process -FilePath $edge -ArgumentList ('--app='+$url) }else{ Start-Process $url }"
if errorlevel 1 pause


