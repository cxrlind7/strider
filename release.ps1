# Publica una versión nueva de Strider en GitHub Releases (la app la encuentra y se actualiza sola).
# Uso:  pwsh -File release.ps1 -Version 2.1 -Notes "Qué cambió"   (-Pre: de prueba, la app no la ofrece todavía)
param([Parameter(Mandatory)][string]$Version, [string]$Notes = "", [switch]$Pre)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$man = "$here\app\AndroidManifest.xml"
$xml = Get-Content $man -Raw
$code = [int]([regex]::Match($xml, 'versionCode="(\d+)"').Groups[1].Value) + 1
$xml = $xml -replace 'versionCode="\d+"', "versionCode=""$code""" -replace 'versionName="[^"]+"', "versionName=""$Version"""
[IO.File]::WriteAllText($man, $xml)
Push-Location $here
try {
    npm test
    if ($LASTEXITCODE) { throw "fallaron las pruebas" }
    & pwsh -File "$here\app\build.ps1"
    if ($LASTEXITCODE) { throw "no compiló" }
    git add -A
    git commit -m "Strider $Version"
    git push
    gh release create "v$Version" "$here\app\Strider.apk" --title "Strider $Version" --notes $Notes @(if ($Pre) { "--prerelease" })
} finally { Pop-Location }
