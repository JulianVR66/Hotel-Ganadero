param(
  [switch]$NoWait
)

$url = 'http://localhost:3000'

if (-not $NoWait) {
  for ($i = 0; $i -lt 45; $i++) {
    try {
      $client = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 3000)
      $client.Close()
      break
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
}

$candidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)

$exe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($exe) {
  Start-Process -FilePath $exe -ArgumentList "--app=$url"
} else {
  Start-Process $url
}
