# 天使召喚のムービーを「天使みぃ」に替える（または元に戻す）。
# 華月きぃを入れる.bat / 元に戻す.bat から呼ばれる。LeonMod の設定には触らない。
param(
    [string]$GamesRoot = (Join-Path $env:APPDATA 'TikTok LIVE Studio\InteractiveGames'),
    [string]$GameDir = '',
    [switch]$Remove,
    [switch]$SkipRunningCheck   # 動作確認用
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$Movie = 'angel_mii.mp4'
$Glb = 'angel_mii.glb'

function Fail($m) { Write-Host ''; Write-Host "【失敗】$m" -ForegroundColor Red; exit 1 }

# ---- ゲームのフォルダを探す ----
$cands = @()
if ($GameDir) { $cands += Get-Item $GameDir -ErrorAction SilentlyContinue }
else {
    if (Test-Path $GamesRoot) {
        $cands += @(Get-ChildItem $GamesRoot -Directory -Filter 'Goose-Egg-Rush_*' -ErrorAction SilentlyContinue)
    }
    foreach ($d in (Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue)) {
        $cands += @(Get-ChildItem $d.Root -Directory -Filter 'Goose-Egg-Rush_*' -ErrorAction SilentlyContinue)
    }
}
$games = @($cands | Where-Object { $_ -and (Test-Path (Join-Path $_.FullName 'BepInEx\plugins\LeonMod.dll')) } |
    Sort-Object LastWriteTime -Descending)
if ($games.Count -eq 0) {
    Write-Host 'LeonMod が入った Goose Egg Rush が見つかりませんでした。'
    $p = Read-Host 'ゲームのフォルダ（Goose-Egg-Rush_… のフォルダ）を貼り付けて Enter'
    $p = $p.Trim('"', ' ')
    if (-not $p -or -not (Test-Path (Join-Path $p 'BepInEx\plugins\LeonMod.dll'))) { Fail "そのフォルダに LeonMod が入っていません: $p" }
    $games = @(Get-Item $p)
}
$game = $games[0].FullName
Write-Host "ゲームのフォルダ: $game"
if (-not $SkipRunningCheck -and (Get-Process GooseEggRush -ErrorAction SilentlyContinue)) { Fail 'Goose Egg Rush が起動中です。ゲームを閉じてから、もう一度実行してください。' }

$plugins = Join-Path $game 'BepInEx\plugins'
$dll = Join-Path $plugins 'AngelSwap.dll'
$dir = Join-Path $plugins 'AngelSwap'
$cfg = Join-Path $game 'BepInEx\config\kii.gooseeggrush.angelswap.cfg'

if ($Remove) {
    foreach ($t in @($dll, $cfg)) { if (Test-Path $t) { Remove-Item $t -Force } }
    if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
    Write-Host ''
    Write-Host '天使降臨を元に戻しました（天使みぃを外しました）。' -ForegroundColor Green
    exit 0
}

New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item (Join-Path $here 'AngelSwap.dll') $plugins -Force
Copy-Item (Join-Path $here $Movie) $dir -Force
Copy-Item (Join-Path $here $Glb) $dir -Force

# 設定：天使の体とムービーを天使みぃにする。テスト用キーはなし。
$text = @"
[General]

## 天使召喚の天使を差し替える
Enabled = true

## 差し替えるモデル。空=天使は元のまま、ムービーだけ差し替える
ModelFile = $Glb

## 押すとギフトなしで天使召喚を呼ぶキー（例: F9）。配信中は空にする
TestKey = 

[Movie]

## 天使召喚のムービーを差し替える
MovieEnabled = true

## 差し替えるムービー
MovieFile = $Movie

[Debug]

LogVideos = false
DumpTree = false
"@
[IO.File]::WriteAllText($cfg, $text, (New-Object Text.UTF8Encoding $false))

Write-Host ''
Write-Host '天使降臨を、天使みぃにしました。' -ForegroundColor Green
Write-Host '天使召喚のギフトが来ると、天使みぃのムービーが流れて、天使みぃが現れます。'
