# LeonMod にキャラ（華月きぃ）と卵の見た目（おしゃぶり）を足す（または外す）。華月きぃを入れる.bat / 元に戻す.bat から呼ばれる。
param(
    [string]$GamesRoot = (Join-Path $env:APPDATA 'TikTok LIVE Studio\InteractiveGames'),
    [string]$GameDir = '',
    [switch]$Remove,
    [switch]$SkipRunningCheck   # 動作確認用
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$Glb = 'kii.glb'      # 足すキャラのファイル
$Name = '華月きぃ'
$Scale = '1.0'         # キャラの大きさ（レオン = 1.0）
$EggGlb = 'pacifier.glb'   # 足す卵の見た目（_lod0〜2 も一緒に入れる）
$EggName = 'おしゃぶり'

function Fail($m) { Write-Host ''; Write-Host "【失敗】$m" -ForegroundColor Red; exit 1 }

# ---- ゲームのフォルダを探す ----
$cands = @()
if ($GameDir) { $cands += Get-Item $GameDir -ErrorAction SilentlyContinue }
else {
    if (Test-Path $GamesRoot) {
        $cands += @(Get-ChildItem $GamesRoot -Directory -Filter 'Goose-Egg-Rush_*' -ErrorAction SilentlyContinue)
    }
    # LIVE Studio 以外の場所に置いている人向け：各ドライブの直下も見る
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
if (-not (Test-Path $cfg)) { Fail "LeonMod の設定ファイルがまだありません。LeonMod を入れたあと、一度ゲームを起動してから、もう一度実行してください。`n($cfg)" }

$lines = [System.Collections.Generic.List[string]](Get-Content $cfg -Encoding UTF8)
function Find-Key($key) {
    for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -match ('^' + [regex]::Escape($key) + '\s*=\s*(.*)$')) { return $i } }
    return -1
}
function Get-Val($i) { return ($lines[$i] -replace '^[^=]*=\s*', '').Trim() }
function Split-List($v) {
    $l = New-Object 'System.Collections.Generic.List[string]'
    if ($v) { foreach ($x in $v.Split(',')) { $l.Add($x.Trim()) } }
    return ,$l   # カンマで List のまま返す
}

$iModel = Find-Key 'ModelPath'; $iScale = Find-Key 'CharacterScales'; $iVoice = Find-Key 'CharacterFiles'; $iChar = Find-Key 'Character'
if ($iModel -lt 0 -or $iScale -lt 0) { Fail '設定ファイルの形が想定と違います（ModelPath / CharacterScales が見つかりません）。' }

$models = Split-List (Get-Val $iModel)
$scales = Split-List (Get-Val $iScale)
while ($scales.Count -lt $models.Count) { $scales.Add('1.0') }
$at = $models.IndexOf($Glb)

Copy-Item $cfg "$cfg.before-$($Glb -replace '\.glb$','')" -Force

if ($Remove) {
    if ($at -ge 0) { $models.RemoveAt($at); if ($at -lt $scales.Count) { $scales.RemoveAt($at) } }
    if ($iVoice -ge 0) {
        $v = (Get-Val $iVoice).Split(';') | Where-Object { $_ -and -not $_.StartsWith("$Glb=") }
        $lines[$iVoice] = 'CharacterFiles = ' + ($v -join ';')
    }
    if ($iChar -ge 0 -and $at -ge 0) {
        $cur = 0
        if ([int]::TryParse((Get-Val $iChar), [ref]$cur)) {
            if ($cur -eq $at) { $cur = 0 } elseif ($cur -gt $at) { $cur-- }
            $lines[$iChar] = "Character = $cur"
        }
    }
    $t = Join-Path $plugDir $Glb
    if (Test-Path $t) { Remove-Item $t -Force }
} else {
    Copy-Item (Join-Path $here $Glb) $plugDir -Force
    if ($at -lt 0) {
        $g = $models.IndexOf('goose')
        if ($g -ge 0) {
            $models.Insert($g, $Glb); $scales.Insert($g, $Scale)
            # 今選んでいるキャラがずれないようにする
            if ($iChar -ge 0) { $cur = 0; if ([int]::TryParse((Get-Val $iChar), [ref]$cur) -and $cur -ge $g) { $lines[$iChar] = "Character = $($cur + 1)" } }
        }
        else { $models.Add($Glb); $scales.Add($Scale) }
    }
    if ($iVoice -ge 0) {
        $v = @((Get-Val $iVoice).Split(';') | Where-Object { $_ -and -not $_.StartsWith("$Glb=") })
        $v += "$Glb="   # 声なし
        $lines[$iVoice] = 'CharacterFiles = ' + ($v -join ';')
    }
}
$lines[$iModel] = 'ModelPath = ' + ($models -join ',')
$lines[$iScale] = 'CharacterScales = ' + ($scales[0..($models.Count - 1)] -join ',')

# ---- 卵の見た目（おしゃぶり）----
$eggFiles = @($EggGlb) + (0..2 | ForEach-Object { $EggGlb -replace '\.glb$', "_lod$_.glb" })
$iEgg = Find-Key 'Models'; $iEggCur = Find-Key 'Current'
$eggs = $null
if ($iEgg -ge 0) {
    $eggs = Split-List (Get-Val $iEgg)
    $eat = $eggs.IndexOf($EggGlb)
    if ($Remove) {
        if ($eat -ge 0) {
            $eggs.RemoveAt($eat)
            $cur = 0
            if ($iEggCur -ge 0 -and [int]::TryParse((Get-Val $iEggCur), [ref]$cur)) {
                # Current は 0=元の卵、1=Models の1つ目
                if ($cur -eq $eat + 1) { $cur = 0 } elseif ($cur -gt $eat + 1) { $cur-- }
                $lines[$iEggCur] = "Current = $cur"
            }
        }
        foreach ($f in $eggFiles) { $t = Join-Path $plugDir $f; if (Test-Path $t) { Remove-Item $t -Force } }
    } else {
        foreach ($f in $eggFiles) { Copy-Item (Join-Path $here $f) $plugDir -Force }
        if ($eat -lt 0) { $eggs.Add($EggGlb) }
    }
    $lines[$iEgg] = 'Models = ' + ($eggs -join ',')
} elseif (-not $Remove) {
    Write-Host '（設定ファイルに卵の見た目の項目が無いので、おしゃぶりは足しませんでした）' -ForegroundColor Yellow
}
[IO.File]::WriteAllLines($cfg, $lines, (New-Object Text.UTF8Encoding $false))

Write-Host ''
if ($Remove) {
    Write-Host "$Name と $EggName を外しました。" -ForegroundColor Green
} else {
    Write-Host "$Name と $EggName を足しました。" -ForegroundColor Green
    Write-Host ("キャラの順番（7 か F7）: " + (($models | ForEach-Object { $_ -replace '\.glb$', '' }) -join ' → '))
    if ($eggs) { Write-Host ("卵の見た目（8 か F8）: egg → " + (($eggs | ForEach-Object { $_ -replace '\.glb$', '' }) -join ' → ')) }
    Write-Host 'ゲームの画面をクリックしてからキーを押してください。'
}
