$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$port = 8893
$pidFile = Join-Path $root '.meshforge-server.pid'
if (Test-Path -LiteralPath $pidFile) {
  $oldPid = [int](Get-Content -LiteralPath $pidFile -Raw)
  $old = Get-CimInstance Win32_Process -Filter "ProcessId = $oldPid" -ErrorAction SilentlyContinue
  if ($old -and $old.CommandLine -like '*http.server*8893*') {
    Start-Process "http://127.0.0.1:$port/"
    exit 0
  }
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}
$check = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Parse('127.0.0.1'), $port)
try { $check.Start() } catch { throw "Port $port is already in use. Close that service or change the MeshForge port before launching." }
$check.Stop()
$python = (Get-Command py.exe -ErrorAction Stop).Source
$server = Start-Process -FilePath $python -ArgumentList @('-3','-m','http.server',"$port",'--bind','127.0.0.1','--directory',"`"$root`"") -WindowStyle Hidden -PassThru
Set-Content -LiteralPath $pidFile -Value $server.Id -Encoding ascii
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 200
  try { $null = Invoke-WebRequest -Uri "http://127.0.0.1:$port/" -TimeoutSec 1 -UseBasicParsing; $ready = $true; break } catch {}
}
if (-not $ready) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue; throw 'MeshForge preview server did not become ready.' }
Start-Process "http://127.0.0.1:$port/"
