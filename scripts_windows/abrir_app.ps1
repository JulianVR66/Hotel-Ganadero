param(
  [string]$BaseDir = '',
  [switch]$CheckOnly
)

if ([string]::IsNullOrWhiteSpace($BaseDir)) {
  $BaseDir = Split-Path -Parent $PSScriptRoot
} else {
  $BaseDir = (Resolve-Path $BaseDir).Path
}

$urlFile = Join-Path $BaseDir 'datos_ganaderia\.server_url'

function Test-ServerReady {
  param([string]$TargetUrl)
  if ([string]::IsNullOrWhiteSpace($TargetUrl)) { return $false }
  try {
    $res = Invoke-WebRequest -Uri "$TargetUrl/api/local-storage/state" -UseBasicParsing -TimeoutSec 2
    return ($res.StatusCode -eq 200)
  } catch {
    return $false
  }
}

function Open-AppWindow {
  param([string]$TargetUrl)
  $candidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )
  $exe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if ($exe) {
    Start-Process -FilePath $exe -ArgumentList "--app=$TargetUrl"
  } else {
    Start-Process $TargetUrl
  }
}

if ($CheckOnly) {
  $candidateUrl = ''
  if (Test-Path $urlFile) {
    $candidateUrl = (Get-Content $urlFile -Raw -ErrorAction SilentlyContinue).Trim()
  }
  if (-not $candidateUrl) {
    $candidateUrl = 'http://127.0.0.1:3000'
  }
  if (Test-ServerReady -TargetUrl $candidateUrl) {
    Open-AppWindow -TargetUrl $candidateUrl
    exit 0
  }
  exit 1
}

$readyUrl = ''
for ($i = 0; $i -lt 60; $i++) {
  if (Test-Path $urlFile) {
    $candidate = (Get-Content $urlFile -Raw -ErrorAction SilentlyContinue).Trim()
    if (Test-ServerReady -TargetUrl $candidate) {
      $readyUrl = $candidate
      break
    }
  }
  Start-Sleep -Milliseconds 500
}

if ($readyUrl) {
  Open-AppWindow -TargetUrl $readyUrl
  exit 0
}

exit 1
