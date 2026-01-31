<#
Use this helper to copy images from a source folder (like your Downloads) into the project's assets folder.
Example:
  .\import_images.ps1 -Source 'C:\Users\ponma\Downloads' -Files 01.jpg,02.jpg,03.jpg
#>
param(
  [Parameter(Mandatory=$true)]
  [string]$Source,

  [string[]]$Files = @('01.jpg','02.jpg','03.jpg','04.jpg','05.jpg')
)

$dest = Join-Path -Path $PSScriptRoot -ChildPath 'assets'
if(-not (Test-Path $dest)){
  New-Item -ItemType Directory -Path $dest | Out-Null
}

foreach($f in $Files){
  $srcPath = Join-Path -Path $Source -ChildPath $f
  if(Test-Path $srcPath){
    Copy-Item -Path $srcPath -Destination $dest -Force
    Write-Host "Copied $f"
  }else{
    Write-Host "Not found: $f in $Source"
  }
}

Write-Host "Done. Open index.html (serve locally) and press the 'Click me' button to load assets into the gallery."