# Reads "Now Playing" from Windows (System Media Transport Controls) and prints one JSON line per update.
# Commands arrive on stdin, one per line: play | pause | toggle | next | previous | seek <seconds>
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($op, [Type]$type) {
  $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $task.Wait(5000)
  return $task.Result
}

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$manager = Await ($managerType::RequestAsync()) $managerType

function Pick-Session {
  $current = $manager.GetCurrentSession()
  $all = @($manager.GetSessions())
  # Order: Spotify playing, current playing, any playing, Spotify, current, first.
  $playing = @($all | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 4 })
  $spotify = $all | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1
  $pick = ($playing | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1)
  if (-not $pick -and $current -and $current.GetPlaybackInfo().PlaybackStatus -eq 4) { $pick = $current }
  if (-not $pick) { $pick = $playing | Select-Object -First 1 }
  if (-not $pick) { $pick = $spotify }
  if (-not $pick) { $pick = $current }
  if (-not $pick) { $pick = $all | Select-Object -First 1 }
  return $pick
}

# PS 5.1 can't bind the WinRT stream (a __ComObject) to AsStreamForRead by overload resolution; reflection can.
$asStreamForRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
function Read-Art($props) {
  try {
    if (-not $props.Thumbnail) { return $null }
    $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $net = $asStreamForRead.Invoke($null, @($stream))
    $ms = New-Object System.IO.MemoryStream
    $net.CopyTo($ms)
    $net.Dispose()
    $bytes = $ms.ToArray()
    if ($bytes.Length -lt 8 -or $bytes.Length -gt 2MB) { return $null }
    $type = if ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8) { 'image/jpeg' } elseif ($bytes[0] -eq 0x89) { 'image/png' } else { 'image/bmp' }
    return "data:$type;base64," + [Convert]::ToBase64String($bytes)
  } catch { return $null }
}

$lastKey = ''
$art = $null
$artTries = 0
# Console.In.ReadLineAsync is synchronous in .NET Framework; Stream.ReadAsync runs on the thread pool instead.
$stdin = [Console]::OpenStandardInput()
$buf = New-Object byte[] 4096
$pending = $stdin.ReadAsync($buf, 0, $buf.Length)
$carry = ''
$commands = New-Object System.Collections.Queue
$nextEmit = [DateTime]::MinValue

while ($true) {
  if ($pending -and $pending.IsCompleted) {
    $n = if ($pending.IsFaulted) { 0 } else { $pending.Result }
    if ($n -le 0) { $pending = $null }  # stdin closed; the parent kills this process on exit
    else {
      $carry += [System.Text.Encoding]::UTF8.GetString($buf, 0, $n)
      $lines = $carry -split "`n"
      $carry = $lines[-1]
      if ($lines.Length -gt 1) { foreach ($l in $lines[0..($lines.Length - 2)]) { if ($l.Trim()) { $commands.Enqueue($l.Trim()) } } }
      $pending = $stdin.ReadAsync($buf, 0, $buf.Length)
    }
  }
  while ($commands.Count -gt 0) {
    $line = $commands.Dequeue()
    try {
      $s = Pick-Session
      if ($s) {
        $parts = $line.Trim().Split(' ')
        switch ($parts[0]) {
          'play' { $null = Await ($s.TryPlayAsync()) ([bool]) }
          'pause' { $null = Await ($s.TryPauseAsync()) ([bool]) }
          'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
          'next' { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
          'previous' { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
          'seek' { $null = Await ($s.TryChangePlaybackPositionAsync([long]([double]$parts[1] * 10000000))) ([bool]) }
        }
      }
    } catch {}
    $nextEmit = [DateTime]::Now.AddMilliseconds(250)
  }

  if ([DateTime]::Now -ge $nextEmit) {
    $nextEmit = [DateTime]::Now.AddMilliseconds(1000)
    $out = @{ ok = $true; active = $false }
    try {
      $s = Pick-Session
      if ($s) {
        $props = Await ($s.TryGetMediaPropertiesAsync()) $propsType
        $info = $s.GetPlaybackInfo()
        $tl = $s.GetTimelineProperties()
        $key = "$($props.Title)|$($props.Artist)"
        if ($key -ne $lastKey) { $lastKey = $key; $artTries = 0; $art = $null; $out.artChanged = $true }
        # Players often publish the cover a moment after the title: retry a few times.
        if (-not $art -and $artTries -lt 5) {
          $artTries++
          $art = Read-Art $props
          if ($art) { $out.artChanged = $true }
        }
        if ($out.artChanged) { $out.art = $art }
        $position = $tl.Position.TotalSeconds
        if ($info.PlaybackStatus -eq 4) { $position += ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds }
        $out.active = $true
        $out.app = $s.SourceAppUserModelId
        $out.title = $props.Title
        $out.artist = $props.Artist
        $out.album = $props.AlbumTitle
        $out.playing = ($info.PlaybackStatus -eq 4)
        $out.position = [Math]::Max(0, [Math]::Min($position, $tl.EndTime.TotalSeconds))
        $out.duration = $tl.EndTime.TotalSeconds
        $out.canSeek = $info.Controls.IsPlaybackPositionEnabled
      }
    } catch { $out = @{ ok = $false; error = $_.Exception.Message } }
    [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  }
  Start-Sleep -Milliseconds 100
}
