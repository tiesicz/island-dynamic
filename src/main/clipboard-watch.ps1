# Prints one JSON line {"text": "..."} whenever the clipboard text changes.
# Runs in its own process: on some PCs reading the clipboard can block, and that must never freeze the island.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -Namespace Island Dynamic -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();'
$lastSeq = [Island Dynamic.Native]::GetClipboardSequenceNumber()
while ($true) {
  Start-Sleep -Milliseconds 1000
  $seq = [Island Dynamic.Native]::GetClipboardSequenceNumber()
  if ($seq -eq $lastSeq) { continue }
  $lastSeq = $seq
  try {
    $text = Get-Clipboard -Raw -Format Text -ErrorAction Stop
    if ($text) {
      if ($text.Length -gt 5000) { $text = $text.Substring(0, 5000) }
      [Console]::Out.WriteLine((@{ text = $text } | ConvertTo-Json -Compress))
      [Console]::Out.Flush()
    }
  } catch {}
}
