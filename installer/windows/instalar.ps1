# Instala o Plaquinhas para o usuário atual (sem precisar de administrador).
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$dest = Join-Path $env:LOCALAPPDATA 'Plaquinhas'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item (Join-Path $src 'Plaquinhas.html') $dest -Force
Copy-Item (Join-Path $src 'plaquinhas.ico') $dest -Force
Copy-Item (Join-Path $src 'desinstalar.ps1') $dest -Force
$html = Join-Path $dest 'Plaquinhas.html'
$icon = Join-Path $dest 'plaquinhas.ico'
$url = ([System.Uri]$html).AbsoluteUri

# Abre como janela de aplicativo (sem barra do navegador) no Edge ou no Chrome; senão, no navegador padrão.
$browsers = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browser = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

$shell = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Plaquinhas.lnk'
foreach ($path in @((Join-Path $desktop 'Plaquinhas.lnk'), $menu)) {
  $lnk = $shell.CreateShortcut($path)
  if ($browser) {
    $lnk.TargetPath = $browser
    $lnk.Arguments = "--app=`"$url`""
  } else {
    $lnk.TargetPath = $html
  }
  $lnk.IconLocation = "$icon,0"
  $lnk.WorkingDirectory = $dest
  $lnk.Description = 'Plaquinhas 3D para Bambu Lab A1'
  $lnk.Save()
}

Write-Host ''
Write-Host 'Plaquinhas instalado em' $dest
Write-Host 'Atalho criado na Área de Trabalho e no Menu Iniciar.'
