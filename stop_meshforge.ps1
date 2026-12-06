$ErrorActionPreference = 'Stop'
$pidFile = Join-Path $PSScriptRoot '.meshforge-server.pid'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Output 'MeshForge server is not recorded as running.'; exit 0 }
$serverPid = [int](Get-Content -LiteralPath $pidFile -Raw)
$server = Get-CimInstance Win32_Process -Filter "ProcessId = $serverPid" -ErrorAction SilentlyContinue
if ($server -and $server.CommandLine -like '*http.server*8893*') { Stop-Process -Id $serverPid -Force }
Remove-Item -LiteralPath $pidFile -Force
Write-Output 'MeshForge loopback server stopped.'
