# Puente entre Reproductor XP y los controles multimedia de Windows (SMTC).
# Lee lo que suena en la app de Spotify (titulo, artista, portada, tiempo) y la controla
# con los mismos botones que usan las teclas multimedia del teclado. No necesita cuenta Premium.
# Entrada (una orden por linea): toggle | play | pause | next | prev | seek <ms>
# Salida (JSON por linea): estado de Spotify cada vez que cambia.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
$out = [System.IO.StreamWriter]::new([Console]::OpenStandardOutput(), $utf8)
$out.AutoFlush = $true
function Emit($obj) { $out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 3)) }

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $asTaskG = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  function Await($op, [Type]$t) {
    $task = $asTaskG.MakeGenericMethod($t).Invoke($null, @($op))
    if (-not $task.Wait(5000)) { return $null }
    return $task.Result
  }
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  if ($null -eq $mgr) { throw 'Windows no respondio' }
} catch {
  Emit @{ ok = $false; error = "$($_.Exception.Message)" }
  exit 1
}
Emit @{ ok = $true; found = $false; ready = $true }

function Get-Spotify {
  foreach ($s in $mgr.GetSessions()) { if ($s.SourceAppUserModelId -match 'spotify') { return $s } }
  return $null
}

function Do-Command($line) {
  $s = Get-Spotify
  if ($null -eq $s) { return }
  $parts = $line.Trim().Split(' ')
  switch ($parts[0]) {
    'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
    'play'   { $null = Await ($s.TryPlayAsync()) ([bool]) }
    'pause'  { $null = Await ($s.TryPauseAsync()) ([bool]) }
    'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
    'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
    'seek'   { $ticks = [long]$parts[1] * 10000; $null = Await ($s.TryChangePlaybackPositionAsync($ticks)) ([bool]) }
  }
}

$reader = [System.IO.StreamReader]::new([Console]::OpenStandardInput(), $utf8)
$pending = $reader.ReadLineAsync()
$last = ''
$lastKey = ''
$lastCover = $null
$nextPoll = [DateTime]::MinValue

while ($true) {
  # Ordenes de la interfaz (sin bloquear)
  if ($pending.IsCompleted) {
    $line = $null
    try { $line = $pending.Result } catch { }
    if ($null -eq $line) { break }   # el reproductor se cerro
    try { Do-Command $line } catch { }
    $pending = $reader.ReadLineAsync()
    $nextPoll = [DateTime]::MinValue
  }

  if ([DateTime]::Now -ge $nextPoll) {
    $nextPoll = [DateTime]::Now.AddMilliseconds(600)
    try {
      $s = Get-Spotify
      if ($null -eq $s) {
        $state = @{ ok = $true; found = $false }
      } else {
        $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $info = $s.GetPlaybackInfo()
        $tl = $s.GetTimelineProperties()
        $title = ''; $artist = ''; $album = ''
        if ($null -ne $props) { $title = $props.Title; $artist = $props.Artist; $album = $props.AlbumTitle }
        $key = "$title|$artist|$album"
        if ($key -ne $lastKey) {
          $lastKey = $key
          $lastCover = $null
          if ($null -ne $props -and $null -ne $props.Thumbnail) {
            try {
              $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
              if ($null -ne $stream) {
                $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
                $ms = New-Object System.IO.MemoryStream
                $net.CopyTo($ms)
                $type = $stream.ContentType; if (-not $type) { $type = 'image/jpeg' }
                $lastCover = "data:$type;base64," + [Convert]::ToBase64String($ms.ToArray())
                $net.Dispose(); $ms.Dispose()
              }
            } catch { $lastCover = $null }
          }
          $coverSent = $false
        }
        $state = @{
          ok = $true; found = $true; app = $s.SourceAppUserModelId
          title = $title; artist = $artist; album = $album
          status = "$($info.PlaybackStatus)"
          pos = [long]$tl.Position.TotalMilliseconds
          dur = [long]$tl.EndTime.TotalMilliseconds
          upd = [long]$tl.LastUpdatedTime.ToUnixTimeMilliseconds()
          canSeek = [bool]$info.Controls.IsPlaybackPositionEnabled
          canNext = [bool]$info.Controls.IsNextEnabled
          canPrev = [bool]$info.Controls.IsPreviousEnabled
          key = $key
        }
      }
      $json = ($state | ConvertTo-Json -Compress -Depth 3)
      if ($json -ne $last) {
        $last = $json
        if ($state.found -and -not $coverSent) { $state.cover = $lastCover; $coverSent = $true }
        Emit $state
      }
    } catch {
      $last = ''
      Emit @{ ok = $true; found = $false; warn = "$($_.Exception.Message)" }
      Start-Sleep -Milliseconds 1500
    }
  }
  Start-Sleep -Milliseconds 40
}
