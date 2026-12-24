// La musique en cours, quel que soit le lecteur : Spotify, YouTube dans un navigateur, Lecteur multimédia… Windows les réunit tous
// (GlobalSystemMediaTransportControls, ce que montrent les touches multimédia du clavier). Aucun compte, aucun mot de passe, aucun réseau.
// shortcut: Windows seulement ; Linux (playerctl) et macOS (osascript) à ajouter quand on pourra les essayer pour de vrai.

// jump : « suivant » passe par la fin du morceau (voir Move-Player), la suite met quelques secondes à venir.
export type Track = { app: string; title: string; artist: string; playing: boolean; next: boolean; prev: boolean; jump: boolean; volume: number | null }
// volume : celui du lecteur, de 0 (ou coupé) à 100 ; null : introuvable, pas de réglage affiché.
export type MediaCommand = 'toggle' | 'next' | 'prev' | 'mute' | `vol ${number}`

// Un seul PowerShell 5.1 reste ouvert : il écrit une ligne JSON quand quelque chose change (« null » : plus de lecteur) et lit les commandes
// sur son entrée. Entrée fermée (session finie, plugin déchargé) : il s'arrête. Pas de guillemets doubles : le script est un argument de -Command.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*1' })[0]
function Wait-Op($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(3000)) { throw 'timeout' }; $t.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$manager = Wait-Op ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
function Get-Player {
  $current = $manager.GetCurrentSession()
  if ($current -and [string]$current.GetPlaybackInfo().PlaybackStatus -eq 'Playing') { return $current }
  foreach ($s in $manager.GetSessions()) { if ([string]$s.GetPlaybackInfo().PlaybackStatus -eq 'Playing') { return $s } }
  $current
}
# Une vidéo YouTube seule n'annonce pas « suivant » à Windows : aller à la fin fait passer YouTube à la suivante (lecture automatique).
# Sans « précédent », revenir au début, comme tout lecteur.
function Test-Seek($s) { $s.GetPlaybackInfo().Controls.IsPlaybackPositionEnabled -and $s.GetTimelineProperties().EndTime.TotalSeconds -gt 1 }
function Move-Player($s, $cmd) {
  $c = $s.GetPlaybackInfo().Controls
  if ($cmd -eq 'toggle') { $op = $s.TryTogglePlayPauseAsync() }
  elseif ($cmd -eq 'next' -and $c.IsNextEnabled) { $op = $s.TrySkipNextAsync() }
  elseif ($cmd -eq 'prev' -and $c.IsPreviousEnabled) { $op = $s.TrySkipPreviousAsync() }
  elseif ($cmd -eq 'next' -and (Test-Seek $s)) { $op = $s.TryChangePlaybackPositionAsync($s.GetTimelineProperties().EndTime.Ticks - 3000000) }
  elseif ($cmd -eq 'prev' -and (Test-Seek $s)) { $op = $s.TryChangePlaybackPositionAsync(0) }
  else { return }
  $null = Wait-Op $op ([bool])
}
# Le volume du lecteur, comme dans le mélangeur de Windows : celui de l'application, pas celui du PC. ~ tient lieu de guillemet double.
$sound = $false
try {
  Add-Type -TypeDefinition (@'
using System; using System.Diagnostics; using System.Runtime.InteropServices;
[ComImport, Guid(~BCDE0395-E52F-467C-8E3D-C4579291692E~)] class DeviceEnumerator {}
[ComImport, Guid(~A95664D2-9614-4F35-A746-DE8DB63617E6~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDeviceEnumerator { void EnumAudioEndpoints(int flow, int mask, out IDevices list); }
[ComImport, Guid(~0BD7A1BE-7A1A-44DB-8397-CC5392387B5E~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevices { void GetCount(out int n); void Item(int i, out IDevice d); }
[ComImport, Guid(~D666063F-1587-4E43-81F1-B948E807363F~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { void Activate(ref Guid id, int context, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid(~77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISessions { void a(); void b(); void GetSessionEnumerator(out ISessionList list); }
[ComImport, Guid(~E2F5BB11-0570-40CA-ACDD-3AA01277DEE8~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISessionList { void GetCount(out int n); void GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[ComImport, Guid(~BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISession { void GetState(out int s); void b(); void c(); void d(); void e(); void f(); void g(); void h(); void i(); void j(); void k(); [PreserveSig] int GetProcessId(out int pid); }
[ComImport, Guid(~87CE5498-68D6-44E5-9215-6DA47EF883D8~), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVolume { void SetMasterVolume(float v, ref Guid g); void GetMasterVolume(out float v); void SetMute(bool m, ref Guid g); void GetMute(out bool m); }
public static class Sound {
  static bool Same(string app, int pid) {
    try { string n = Process.GetProcessById(pid).ProcessName; return n.Length > 2 && app.IndexOf(n, StringComparison.OrdinalIgnoreCase) >= 0; } catch { return false; }
  }
  // want : 0 à 100 règle, -2 coupe ou remet le son, -1 lit. Rend le volume, 0 si le son est coupé, -1 si le lecteur est introuvable.
  public static int Volume(string app, int want) {
    IDevices devices; int count; int result = -1; bool playing = false; Guid none = Guid.Empty; Guid id = typeof(ISessions).GUID;
    ((IDeviceEnumerator)new DeviceEnumerator()).EnumAudioEndpoints(0, 1, out devices);
    devices.GetCount(out count);
    for (int d = 0; d < count; d++) {
      try {
        IDevice device; object o; ISessionList list; int n;
        devices.Item(d, out device); device.Activate(ref id, 23, IntPtr.Zero, out o);
        ((ISessions)o).GetSessionEnumerator(out list); list.GetCount(out n);
        for (int i = 0; i < n; i++) {
          object s; int pid; int state; float v; bool mute;
          list.GetSession(i, out s);
          if (((ISession)s).GetProcessId(out pid) < 0 || pid == 0 || !Same(app, pid)) continue;
          IVolume volume = (IVolume)s;
          volume.GetMute(out mute);
          if (want == -2) volume.SetMute(!mute, ref none);
          if (want >= 0) { volume.SetMasterVolume(want / 100f, ref none); if (mute) volume.SetMute(false, ref none); }
          volume.GetMasterVolume(out v); volume.GetMute(out mute); ((ISession)s).GetState(out state);
          if (result < 0 || (state == 1 && !playing)) { result = mute ? 0 : (int)Math.Round(v * 100); playing = state == 1; }
        }
      } catch { }
    }
    return result;
  }
}
'@).Replace('~', [string][char]34)
  $sound = $true
} catch { }
# Le programme derrière l'identifiant du lecteur : presque toujours écrit dedans, sauf pour ceux-ci.
function Set-Sound($s, $want) {
  if (-not $sound) { return $null }
  $id = $s.SourceAppUserModelId
  if ($id -match '^(308046B0AF4A39CB|F0DC299D809B9700)') { $id = 'firefox' } elseif ($id -match 'ZuneMusic') { $id = 'Microsoft.Media.Player' }
  $v = [Sound]::Volume($id, $want)
  if ($v -ge 0) { $v }
}
$in = New-Object System.IO.StreamReader ([Console]::OpenStandardInput())
$read = $in.ReadLineAsync()
$last = ''
while ($true) {
  $line = 'null'
  try {
    $s = Get-Player
    if ($s) {
      $i = $s.GetPlaybackInfo()
      $p = Wait-Op ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      if ($p.Title -and @('Playing', 'Paused', 'Changing') -contains [string]$i.PlaybackStatus) {
        $line = [ordered]@{ app = $s.SourceAppUserModelId; title = $p.Title; artist = $p.Artist; playing = ([string]$i.PlaybackStatus -ne 'Paused'); next = [bool]($i.Controls.IsNextEnabled -or (Test-Seek $s)); prev = [bool]($i.Controls.IsPreviousEnabled -or (Test-Seek $s)); jump = -not $i.Controls.IsNextEnabled; volume = Set-Sound $s -1 } | ConvertTo-Json -Compress
      }
    }
  } catch { $line = $last }
  if ($line -and $line -ne $last) { [Console]::Out.WriteLine($line); [Console]::Out.Flush(); $last = $line }
  if ($read.Wait(1000)) {
    $cmd = $read.Result
    if ($null -eq $cmd) { exit 0 }
    $read = $in.ReadLineAsync()
    try {
      $s = Get-Player
      if ($s -and $cmd -eq 'mute') { $null = Set-Sound $s -2; continue }
      if ($s -and $cmd -match '^vol (\\d{1,3})$') { $null = Set-Sound $s ([Math]::Min(100, [int]$Matches[1])); continue }
      if ($s) { Move-Player $s $cmd }
    } catch { }
    Start-Sleep -Milliseconds 200 # le temps que le lecteur change : son nouvel état s'affiche tout de suite
  }
}
`
export const mediaArgv = (): string[] => ['powershell', '-NoProfile', '-InputFormat', 'None', '-Command', SCRIPT.trim()]

const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : '')
// Une ligne du guetteur -> le morceau ; null : rien ne joue ; undefined : ligne illisible, on garde l'état d'avant.
export function parseTrack(line: string): Track | null | undefined {
  try {
    const o = JSON.parse(line) as Record<string, unknown> | null
    if (o === null) return null
    const title = clean(o.title)
    return title === '' ? null : { app: appName(clean(o.app)), title, artist: clean(o.artist), playing: o.playing === true, next: o.next === true, prev: o.prev === true, jump: o.jump === true, volume: typeof o.volume === 'number' ? Math.min(100, Math.max(0, Math.round(o.volume))) : null }
  } catch {
    return undefined
  }
}

// Le nom du lecteur, d'après l'identifiant que Windows lui donne. Un navigateur ne dit pas quel site joue.
const APPS: [RegExp, string][] = [
  [/spotify/i, 'Spotify'], [/chrome/i, 'Chrome'], [/edge/i, 'Edge'], [/firefox|^308046B0AF4A39CB$|^F0DC299D809B9700$/i, 'Firefox'], [/brave/i, 'Brave'], [/opera/i, 'Opera'], [/vivaldi/i, 'Vivaldi'],
  [/deezer/i, 'Deezer'], [/applemusic/i, 'Apple Music'], [/itunes/i, 'iTunes'], [/tidal/i, 'TIDAL'], [/youtube/i, 'YouTube'], [/zunemusic/i, 'Media Player'], [/vlc|videolan/i, 'VLC'],
]
export const appName = (id: string): string =>
  APPS.find(([re]) => re.test(id))?.[1] ?? (id.split(/[\\/!]/)[0] ?? '').replace(/_.*$/, '').replace(/\.exe$/i, '').split('.').pop()!.slice(0, 20)

// L'égaliseur : chaque barre monte vite et retombe plus lentement, comme un vrai, chacune à son rythme ; les graves bougent plus que les aigus.
// Un dessin, pas une mesure du son. À plat en pause.
const EQ_H = 16
export function mediaSvg(playing: boolean, color: string): string {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const bars = [1, 0.95, 0.8, 0.7, 0.55].map((power, i) => {
    const beats = 9 + i * 2
    const hs = [3]
    const times = [0]
    for (let b = 0; b < beats; b++) {
      const low = b === beats - 1 ? 3 : 2 + rnd() * 4 * power
      hs.push(5 + (EQ_H - 5) * power * (0.45 + 0.55 * rnd()), low)
      times.push((b + 0.3) / beats, (b + 1) / beats)
    }
    const list = (v: number[], digits: number) => v.map(x => +x.toFixed(digits)).join(';')
    const splines = Array.from({ length: beats }, () => '.2 .7 .4 1;.4 0 .6 1').join(';')
    const anim = (name: string, v: number[]) => `<animate attributeName="${name}" values="${list(v, 1)}" keyTimes="${list(times, 3)}" calcMode="spline" keySplines="${splines}" begin="-${(i * 1.7).toFixed(1)}s" dur="${4.4 + i * 0.35}s" repeatCount="indefinite"/>`
    const h = playing ? hs[1]! : 2
    return `<rect x="${i * 4.5}" y="${+(EQ_H - h).toFixed(1)}" width="3" height="${+h.toFixed(1)}" rx="1" fill="${color}">${playing ? anim('height', hs) + anim('y', hs.map(v => EQ_H - v)) : ''}</rect>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 ${EQ_H}">${bars.join('')}</svg>`
}
