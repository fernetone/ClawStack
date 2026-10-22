$ErrorActionPreference = "Continue"

$env:ProgramData = "C:\ProgramData"
$ComposeRoot = Split-Path -Parent $PSScriptRoot
$ComposeFile = Join-Path $ComposeRoot "compose.yaml"
$LogDir = Join-Path $env:LOCALAPPDATA "ClawStack"
$LogFile = Join-Path $LogDir "docker-startup.log"
$DockerDesktop = Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"
$Containers = @(
    "clawstack-openclaw-1",
    "clawstack-claw3d-1",
    "clawstack-mission-control-1",
    "clawstack-ollama-bridge-1",
    "clawstack-studio-bridge-1"
)

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogFile -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
}

function Test-DockerEngine {
    & docker version --format "{{.Server.Version}}" *> $null
    return ($LASTEXITCODE -eq 0)
}

function Get-ContainerHealth([string]$Name) {
    $raw = & docker inspect -f "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}" $Name 2>$null
    if ($LASTEXITCODE -ne 0) { return "missing" }
    return [string]$raw
}

function Test-HostEndpoint([string]$Url) {
    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 8
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500)
    } catch {
        return $false
    }
}

function Test-StackHealthy {
    foreach ($name in $Containers) {
        if ((Get-ContainerHealth $name) -ne "healthy") { return $false }
    }
    return (Test-HostEndpoint "http://127.0.0.1:3000/api/health") -and
           (Test-HostEndpoint "http://127.0.0.1:3020/api/health")
}

function Wait-ForContainerHealth([string]$Name, [int]$TimeoutSeconds) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if ((Get-ContainerHealth $Name) -eq "healthy") { return $true }
        Start-Sleep -Seconds 5
    }
    return $false
}

function Wait-ForStackHealth([int]$TimeoutSeconds) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-StackHealthy) { return $true }
        Start-Sleep -Seconds 5
    }
    return $false
}

Write-Log "ClawStack startup iniciado."

if (-not (Test-DockerEngine)) {
    Write-Log "Docker Engine indisponivel; iniciando Docker Desktop."
    if (Test-Path -LiteralPath $DockerDesktop) {
        Start-Process -FilePath $DockerDesktop -WindowStyle Hidden
    } else {
        Write-Log "ERRO: Docker Desktop nao encontrado."
        exit 10
    }
}

$dockerDeadline = (Get-Date).AddMinutes(5)
while (-not (Test-DockerEngine)) {
    if ((Get-Date) -ge $dockerDeadline) {
        Write-Log "ERRO: Docker Engine nao ficou pronto em 5 minutos."
        exit 11
    }
    Start-Sleep -Seconds 5
}

Set-Location -LiteralPath $ComposeRoot
$env:COMPOSE_PROJECT_NAME = "clawstack"

& docker compose -f $ComposeFile config --quiet *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERRO: docker compose config falhou."
    exit 13
}

if (Test-StackHealthy) {
    Write-Log "ClawStack ja estava totalmente healthy."
    exit 0
}

Write-Log "Subindo ClawStack sem rebuild."
& docker compose -f $ComposeFile up -d --no-build *>> $LogFile

# OpenClaw owner leases live for five minutes. The fixed container hostname lets
# OpenClaw prove a previous same-host process is gone; this longer wait also
# safely covers a lease left by an interrupted pre-fix shutdown.
if (-not (Wait-ForContainerHealth "clawstack-openclaw-1" 480)) {
    Write-Log "OpenClaw ainda nao ficou healthy; recriando containers."
    & docker compose -f $ComposeFile up -d --force-recreate --no-build *>> $LogFile
    if (-not (Wait-ForContainerHealth "clawstack-openclaw-1" 480)) {
        Write-Log "ERRO: OpenClaw nao ficou healthy apos recuperacao."
        exit 20
    }
}

& docker compose -f $ComposeFile up -d --no-build *>> $LogFile

if (Wait-ForStackHealth 180) {
    Write-Log "SUCESSO: ClawStack healthy; portas 3000/3020 respondendo."
    exit 0
}

Write-Log "Stack parcial detectado; recriando containers sem tocar nos volumes."
& docker compose -f $ComposeFile up -d --force-recreate --no-build *>> $LogFile

if (Wait-ForStackHealth 480) {
    Write-Log "SUCESSO: ClawStack recuperado por recriacao limpa."
    exit 0
}

Write-Log "ERRO: ClawStack nao atingiu estado healthy dentro do limite."
exit 21
