# LeonMod の悪魔降臨の悪魔（騎士）を「2人の悪魔」に替える（または元に戻す）。
# 華月きぃを入れる.bat / 元に戻す.bat から呼ばれる。キャラや卵の設定には触らない。
param(
    [string]$GamesRoot = (Join-Path $env:APPDATA 'TikTok LIVE Studio\InteractiveGames'),
    [string]$GameDir = '',
    [switch]$Remove,
    [switch]$SkipRunningCheck   # 動作確認用
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$Glb = 'demon_duo.glb'
$Movie = 'duo_demon.mp4'
$Name = '2人の悪魔'
# 悪魔にするときの設定（元の値は prev ファイルに残して、戻すときに使う）
$Set = [ordered]@{
    'KnightEnabled' = 'true'
    'KnightFile'    = $Glb
    'KnightSink'    = '0'       # 騎士の剣を地面に刺す用。不要
    'CapeSway'      = '0'       # 騎士のマント用の揺れ。不要
    'EffectRecolor' = 'false'   # 悪魔のエフェクトを元の色のままにする
    'MovieEnabled'  = 'true'    # 悪魔降臨のムービーを2人の悪魔版にする
    'MovieFile'     = $Movie
}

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

$plugDir = Join-Path $game 'BepInEx\plugins\LeonMod'
$cfg = Join-Path $game 'BepInEx\config\graphica.gooseeggrush.leonmod.cfg'
$prev = Join-Path $plugDir ($Glb -replace '\.glb$', '.prev.txt')
if (-not (Test-Path $cfg)) { Fail "LeonMod の設定ファイルがまだありません。LeonMod を入れたあと、一度ゲームを起動してから、もう一度実行してください。`n($cfg)" }

$lines = [System.Collections.Generic.List[string]](Get-Content $cfg -Encoding UTF8)
function Find-Key($key) {
    for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -match ('^' + [regex]::Escape($key) + '\s*=')) { return $i } }
    return -1
}
function Get-Val($i) { return ($lines[$i] -replace '^[^=]*=\s*', '').Trim() }

foreach ($k in $Set.Keys) { if ((Find-Key $k) -lt 0) { Fail "設定ファイルの形が想定と違います（$k が見つかりません）。" } }
Copy-Item $cfg "$cfg.before-$($Glb -replace '\.glb$','')" -Force

if ($Remove) {
    $iFile = Find-Key 'KnightFile'
    if ((Get-Val $iFile) -eq $Glb) {
        if (Test-Path $prev) {
            foreach ($l in (Get-Content $prev -Encoding UTF8)) {
                if ($l -match '^([^=]+)=(.*)$') { $i = Find-Key $Matches[1]; if ($i -ge 0) { $lines[$i] = "$($Matches[1]) = $($Matches[2])" } }
            }
        } else {
            # 元の値が残っていないときは LeonMod の最初の値に戻す
            $def = [ordered]@{ KnightEnabled = 'true'; KnightFile = 'knight.glb'; KnightSink = '0.02'; CapeSway = '0.04'; EffectRecolor = 'true'; MovieEnabled = 'true'; MovieFile = 'stormblade.mp4' }
            foreach ($k in $def.Keys) { $lines[(Find-Key $k)] = "$k = $($def[$k])" }
        }
    } else {
        Write-Host '（悪魔はすでに別のモデルに替わっていたので、設定はそのままにしました）' -ForegroundColor Yellow
    }
    [IO.File]::WriteAllLines($cfg, $lines, (New-Object Text.UTF8Encoding $false))
    foreach ($t in @((Join-Path $plugDir $Glb), (Join-Path $plugDir $Movie), $prev)) { if (Test-Path $t) { Remove-Item $t -Force } }
    Write-Host ''
    Write-Host "悪魔を元に戻しました（$Name を外しました）。" -ForegroundColor Green
    exit 0
}

Copy-Item (Join-Path $here $Glb) $plugDir -Force
Copy-Item (Join-Path $here $Movie) $plugDir -Force
# 元の値を残す（もう一度実行しても、最初の値を上書きしない）
if (-not (Test-Path $prev)) {
    $keep = foreach ($k in $Set.Keys) { "$k=$(Get-Val (Find-Key $k))" }
    [IO.File]::WriteAllLines($prev, [string[]]$keep, (New-Object Text.UTF8Encoding $false))
}
foreach ($k in $Set.Keys) { $lines[(Find-Key $k)] = "$k = $($Set[$k])" }
[IO.File]::WriteAllLines($cfg, $lines, (New-Object Text.UTF8Encoding $false))

Write-Host ''
Write-Host "悪魔降臨の悪魔とムービーを $Name にしました。" -ForegroundColor Green
Write-Host '自分のキャラが MOD のキャラ（レオン・華月きぃなど）のときに、悪魔降臨のギフトで出ます。'
Write-Host 'ガチョウのときは、ゲーム本来の悪魔のままです。'
