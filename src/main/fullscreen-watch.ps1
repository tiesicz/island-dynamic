# Prints {"full":true|false,"exe":"..."} whenever the foreground window enters or leaves full screen (games, videos, slides).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -Namespace Island Dynamic -Name Win -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
[StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
[DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
'@
$last = $null
while ($true) {
  $full = $false; $exe = ''
  try {
    $h = [Island Dynamic.Win]::GetForegroundWindow()
    if ($h -ne [IntPtr]::Zero) {
      $cls = New-Object System.Text.StringBuilder 256
      $null = [Island Dynamic.Win]::GetClassName($h, $cls, 256)
      # Desktop and shell surfaces cover the screen too, but are not "full screen apps".
      if (@('Progman', 'WorkerW', 'Shell_TrayWnd', 'Windows.UI.Core.CoreWindow') -notcontains $cls.ToString()) {
        $r = New-Object Island Dynamic.Win+RECT
        $null = [Island Dynamic.Win]::GetWindowRect($h, [ref]$r)
        $mi = New-Object Island Dynamic.Win+MONITORINFO
        $mi.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($mi)
        $null = [Island Dynamic.Win]::GetMonitorInfo([Island Dynamic.Win]::MonitorFromWindow($h, 2), [ref]$mi)
        $m = $mi.rcMonitor
        $full = ($r.Left -le $m.Left -and $r.Top -le $m.Top -and $r.Right -ge $m.Right -and $r.Bottom -ge $m.Bottom)
        if ($full) {
          $procId = 0; $null = [Island Dynamic.Win]::GetWindowThreadProcessId($h, [ref]$procId)
          $exe = (Get-Process -Id $procId -ErrorAction SilentlyContinue).ProcessName
        }
      }
    }
  } catch {}
  $state = "$full|$exe"
  if ($state -ne $last) {
    $last = $state
    [Console]::Out.WriteLine((@{ full = $full; exe = "$exe" } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  }
  Start-Sleep -Milliseconds 1500
}
