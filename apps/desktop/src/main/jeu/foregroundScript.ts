/**
 * L'écoute du premier plan (carte 09f) : un seul PowerShell, au script constant, que Windows réveille quand une autre
 * fenêtre passe devant (`SetWinEventHook`). Mesuré : aucun travail du processeur en une minute, 66 Mo de mémoire.
 * Rien de l'extérieur n'entre dans le script : il ne lit que des numéros de programme à suivre. Il s'arrête avec
 * Jarvis (fin de son entrée).
 *
 * `J<tab>chemin` : un jeu que Windows connaît ; `F<tab>numéro<tab>chemin` : le programme au premier plan ;
 * `X<tab>numéro` : ce programme est fermé.
 */
export const FOREGROUND_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text; using System.Threading; using Microsoft.Win32;
public static class PremierPlan {
  delegate void Rappel(IntPtr h, uint e, IntPtr w, int o, int c, uint t, uint ms);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x; public int y; }
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint a, uint b, IntPtr m, Rappel r, uint p, uint t, uint f);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint c);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, uint p);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref int n);
  static uint dernier; static int connus = -1;
  static void Connus() {
    try {
      using (var k = Registry.CurrentUser.OpenSubKey("System\\GameConfigStore\\Children")) {
        if (k == null || k.SubKeyCount == connus) return;
        connus = k.SubKeyCount;
        foreach (var n in k.GetSubKeyNames()) using (var e = k.OpenSubKey(n)) {
          var c = e == null ? null : e.GetValue("MatchedExeFullPath") as string;
          if (!String.IsNullOrEmpty(c)) Console.Out.WriteLine("J\t" + c);
        }
      }
    } catch (Exception) { }
  }
  static Rappel garde;
  // Pas le droit d'attendre ce programme : on regarde s'il existe encore.
  static bool Existe(uint pid) {
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return Marshal.GetLastWin32Error() == 5;
    uint code; bool lu = GetExitCodeProcess(p, out code); CloseHandle(p);
    return !lu || code == 259;
  }
  // Le seul droit demandé : attendre la fin du programme.
  static void Suivre(uint pid) {
    var t = new Thread(() => {
      IntPtr p = OpenProcess(0x100000, false, pid);
      bool fini = false;
      if (p != IntPtr.Zero) { fini = WaitForSingleObject(p, 0xFFFFFFFF) == 0; CloseHandle(p); }
      // Attente refusée (jeu protégé) : ce n'est pas une fin.
      if (!fini) while (Existe(pid)) Thread.Sleep(5000);
      Console.Out.WriteLine("X\t" + pid); Console.Out.Flush();
    });
    t.IsBackground = true; t.Start();
  }
  static void Dire(IntPtr h) {
    uint pid; GetWindowThreadProcessId(h, out pid);
    if (pid == 0 || pid == dernier) return;
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return;
    var s = new StringBuilder(1024); int n = 1024;
    bool ok = QueryFullProcessImageName(p, 0, s, ref n); CloseHandle(p);
    if (!ok) return;
    dernier = pid; Connus(); Console.Out.WriteLine("F\t" + pid + "\t" + s); Console.Out.Flush();
  }
  public static void Ecouter() {
    var fin = new Thread(() => { string l; uint pid; while ((l = Console.In.ReadLine()) != null) if (UInt32.TryParse(l, out pid) && pid > 0) Suivre(pid); Environment.Exit(0); }); fin.IsBackground = true; fin.Start();
    garde = (h, e, w, o, c, t, ms) => Dire(w);
    SetWinEventHook(3, 3, IntPtr.Zero, garde, 0, 0, 0);
    Dire(GetForegroundWindow());
    MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
  }
}
'@
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
[PremierPlan]::Ecouter()
`;
