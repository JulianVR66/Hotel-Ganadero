param(
  [Parameter(Mandatory = $true)]
  [string]$BaseDir
)

$resolvedBase = (Resolve-Path $BaseDir).Path
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'Hotel Ganadero.lnk'
$targetBat = Join-Path $resolvedBase 'Abrir_Hotel_Ganadero.bat'

$shell = New-Object -ComObject WScript.Shell
$sc = $shell.CreateShortcut($shortcutPath)
$sc.TargetPath = $targetBat
$sc.WorkingDirectory = $resolvedBase
$sc.Description = 'Abrir Hotel Ganadero (Local sin internet)'
$sc.WindowStyle = 7
$sc.IconLocation = 'shell32.dll,44'
$sc.Save()

Write-Host "Acceso directo creado correctamente en: $shortcutPath"
