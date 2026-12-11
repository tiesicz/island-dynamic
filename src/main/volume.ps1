# Master volume of the default speaker via Core Audio. Prints {"level":0-100,"muted":bool} on every change.
# Commands on stdin, one per line: set <0-100> | mute <0|1>
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace Island Dynamic {
  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr p); int UnregisterControlChangeNotify(IntPtr p);
    int GetChannelCount(out int c);
    int SetMasterVolumeLevel(float l, ref Guid g); int SetMasterVolumeLevelScalar(float l, ref Guid g);
    int GetMasterVolumeLevel(out float l); int GetMasterVolumeLevelScalar(out float l);
    int SetChannelVolumeLevel(uint n, float l, ref Guid g); int SetChannelVolumeLevelScalar(uint n, float l, ref Guid g);
    int GetChannelVolumeLevel(uint n, out float l); int GetChannelVolumeLevelScalar(uint n, out float l);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
  }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int EnumAudioEndpoints(int f, int s, out IntPtr d); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
  public static class Volume {
    static IAudioEndpointVolume Endpoint() {
      var en = (IMMDeviceEnumerator)new MMDeviceEnumerator();
      IMMDevice dev; Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));
      var iid = typeof(IAudioEndpointVolume).GUID; object o;
      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));
      return (IAudioEndpointVolume)o;
    }
    public static int Get() { float l; Endpoint().GetMasterVolumeLevelScalar(out l); return (int)Math.Round(l * 100); }
    public static bool Muted() { bool m; Endpoint().GetMute(out m); return m; }
    public static void Set(int level) { var g = Guid.Empty; Endpoint().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, level)) / 100f, ref g); }
    public static void Mute(bool m) { var g = Guid.Empty; Endpoint().SetMute(m, ref g); }
  }
}
'@
$stdin = [Console]::OpenStandardInput()
$buf = New-Object byte[] 1024
$pending = $stdin.ReadAsync($buf, 0, $buf.Length)
$carry = ''
$last = ''
while ($true) {
  if ($pending -and $pending.IsCompleted) {
    $n = if ($pending.IsFaulted) { 0 } else { $pending.Result }
    if ($n -le 0) { $pending = $null } else {
      $carry += [System.Text.Encoding]::UTF8.GetString($buf, 0, $n)
      $lines = $carry -split "`n"; $carry = $lines[-1]
      if ($lines.Length -gt 1) {
        foreach ($l in $lines[0..($lines.Length - 2)]) {
          $p = $l.Trim().Split(' ')
          try {
            if ($p[0] -eq 'set') { [Island Dynamic.Volume]::Set([int]$p[1]) }
            if ($p[0] -eq 'mute') { [Island Dynamic.Volume]::Mute($p[1] -eq '1') }
          } catch {}
        }
      }
      $pending = $stdin.ReadAsync($buf, 0, $buf.Length)
    }
  }
  try {
    $state = @{ level = [Island Dynamic.Volume]::Get(); muted = [Island Dynamic.Volume]::Muted() }
    $json = $state | ConvertTo-Json -Compress
    if ($json -ne $last) { $last = $json; [Console]::Out.WriteLine($json); [Console]::Out.Flush() }
  } catch {}
  Start-Sleep -Milliseconds 300
}
