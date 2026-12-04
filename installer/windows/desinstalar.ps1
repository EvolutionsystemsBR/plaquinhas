# Remove o Plaquinhas e os atalhos. Projetos .plaquinha.json salvos por você não são apagados.
$dest = Join-Path $env:LOCALAPPDATA 'Plaquinhas'
Remove-Item (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Plaquinhas.lnk') -ErrorAction SilentlyContinue
Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) 'Plaquinhas.lnk') -ErrorAction SilentlyContinue
Set-Location $env:TEMP
Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Plaquinhas removido.'
