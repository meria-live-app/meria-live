# 華月きぃセットの中身をゲームに入れる（または外す）。KiiUpdate.ps1 から呼ばれる。
# 新しい物を足すときは、files\ に置いて、下の $steps に1行足す。
param(
    [Parameter(Mandatory = $true)][string]$GameDir,
    [switch]$Remove
)
$ErrorActionPreference = 'Stop'
$files = Join-Path $PSScriptRoot 'files'

# 入れる順番（外すときは逆順）
$steps = @(
    'add_char.ps1',     # 華月きぃ・おしゃぶり
    'add_demon.ps1',    # 悪魔降臨 → 2人の悪魔
    'add_angel.ps1'     # 天使降臨 → 天使みぃ
)
if ($Remove) { [array]::Reverse($steps) }

foreach ($s in $steps) {
    $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $files $s), '-GameDir', $GameDir, '-SkipRunningCheck')
    if ($Remove) { $a += '-Remove' }
    & powershell.exe @a
    if ($LASTEXITCODE -ne 0) { Write-Host "【失敗】$s" -ForegroundColor Red; exit 1 }
}
exit 0
