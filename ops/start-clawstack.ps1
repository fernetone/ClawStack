$ErrorActionPreference = 'SilentlyContinue'
$Distro = 'Ubuntu-24.04'
$BaseDir = Join-Path $env:USERPROFILE 'clawstack'
$ProxyScript = Join-Path $BaseDir 'ollama-wsl-proxy.cjs'

$keepAlive = Get-CimInstance Win32_Process -Filter "name='wsl.exe'" | Where-Object { $_.CommandLine -like "*$Distro*" -and $_.CommandLine -like '*sleep*infinity*' }
if (-not $keepAlive) {
  Start-Process -FilePath "$env:SystemRoot\System32\wsl.exe" -ArgumentList @('-d',$Distro,'--exec','sleep','infinity') -WindowStyle Hidden
}

$wslHostIp = $null
for ($i = 0; $i -lt 30 -and -not $wslHostIp; $i++) {
  $wslHostIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.InterfaceAlias -like 'vEthernet (WSL*' } |
    Select-Object -First 1 -ExpandProperty IPAddress
  if (-not $wslHostIp) { Start-Sleep -Seconds 1 }
}

$proxy = Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $_.CommandLine -like '*ollama-wsl-proxy.cjs*' }
if (-not $proxy -and $wslHostIp -and (Test-Path $ProxyScript)) {
  Start-Process -FilePath 'node.exe' -ArgumentList @($ProxyScript) -WorkingDirectory $BaseDir -WindowStyle Hidden
}


