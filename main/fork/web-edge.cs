// [FORK] Janela do motor do Edge (WebView2) por cima da tela do Orbitals (docs/APPS-CONSOLE-PLAN.md, fatias 4 e 5).
// Compilada no PC pelo web-edge.js, com o csc do Windows (só aceita C# 5). Não decide nada: recebe comandos por linha
// na entrada, separados por tab, e devolve eventos na saída. Se o Orbitals fechar, a entrada acaba e ela fecha junto.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

static class Program {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  static StreamWriter saida;
  public static void Diz(params string[] p) {
    for (int i = 0; i < p.Length; i++) p[i] = (p[i] ?? "").Replace('\t', ' ').Replace('\r', ' ').Replace('\n', ' ');
    lock (saida) { try { saida.Write(string.Join("\t", p) + "\n"); saida.Flush(); } catch (IOException) { Environment.Exit(0); } }
  }
  // dono (HWND), pasta de dados, perfil, idioma, endereços aceitos ("*" = navegador), modo opcional ("desktop")
  [STAThread] static int Main(string[] a) {
    saida = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    if (a.Length < 5) return 2;
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
    try { CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch (Exception) { Diz("erro", "sem-webview2"); return 3; }
    bool desktop = a.Length >= 6 && a[5] == "desktop";
    Application.Run(new Janela(new IntPtr(long.Parse(a[0])), a[1], a[2], a[3], a[4], desktop));
    return 0;
  }
}

class Janela : Form {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr dep, int x, int y, int w, int a, uint f);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);

  readonly IntPtr dono;
  readonly string pasta, perfil, idioma;
  readonly string[] hosts;
  readonly bool modoDesktop;
  readonly Dictionary<string, Action<bool>> perguntas = new Dictionary<string, Action<bool>>();
  CoreWebView2Controller ctl;
  CoreWebView2 web;
  bool querVer, saindo;
  int seq, baixando, confirmou;
  Rectangle atual;

  public Janela(IntPtr dono, string pasta, string perfil, string idioma, string hosts, bool modoDesktop) {
    this.dono = dono; this.pasta = pasta; this.perfil = perfil; this.idioma = idioma; this.hosts = hosts.Split(','); this.modoDesktop = modoDesktop;
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual;
    BackColor = Color.FromArgb(13, 14, 17); Text = "Orbitals Game"; AutoScaleMode = AutoScaleMode.None;
  }
  protected override bool ShowWithoutActivation { get { return !modoDesktop; } }
  protected override CreateParams CreateParams {
    get { // popup com dono: fica sempre por cima do Orbitals, some com ele; no Console nunca toma foco, no Desktop aceita teclado físico
      var p = base.CreateParams; p.Parent = dono; p.Style = unchecked((int)0x80000000);
      p.ExStyle |= modoDesktop ? 0x80 : (0x08000000 | 0x80);
      return p;
    }
  }
  protected override void WndProc(ref Message m) {
    if (!modoDesktop && m.Msg == 0x21) { m.Result = new IntPtr(3); return; } // WM_MOUSEACTIVATE: MA_NOACTIVATE (só no Console)
    base.WndProc(ref m);
  }
  protected override void SetVisibleCore(bool v) {
    if (!IsHandleCreated) { CreateHandle(); Comeca(); v = false; }
    base.SetVisibleCore(v);
  }

  async void Comeca() {
    new Thread(Le) { IsBackground = true }.Start();
    var rel = new System.Windows.Forms.Timer { Interval = 150 };
    rel.Tick += delegate { Encaixa(); };
    rel.Start();
    try {
      // As mesmas opções em todas as janelas: é a condição para dividirem a pasta de dados. A versão mínima é antiga de
      // propósito: a do pacote pode ser mais nova que o WebView2 do PC.
      var op = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required", idioma, "120.0.2210.55");
      var amb = await CoreWebView2Environment.CreateAsync(null, pasta, op);
      var co = amb.CreateCoreWebView2ControllerOptions();
      co.ProfileName = perfil;
      ctl = await amb.CreateCoreWebView2ControllerAsync(Handle, co);
      web = ctl.CoreWebView2;
      Prepara();
      Encaixa();
      ctl.IsVisible = true;
      Program.Diz("pronta");
    } catch (Exception e) { Program.Diz("erro", e.GetType().Name + " " + e.Message); Environment.Exit(4); }
  }

  bool Aceita(string url) {
    Uri u;
    if (url == "about:blank") return true;
    if (!Uri.TryCreate(url, UriKind.Absolute, out u) || u.UserInfo != "") return false;
    if (hosts[0] == "*") return u.Scheme == "https" || u.Scheme == "http";
    if (u.Scheme != "https" || !u.IsDefaultPort) return false;
    foreach (var h in hosts) if (u.Host == h || (h.StartsWith(".") && (u.Host.EndsWith(h) || u.Host == h.Substring(1)))) return true;
    return false;
  }

  void Prepara() {
    ctl.DefaultBackgroundColor = hosts[0] == "*" ? Color.White : BackColor; // site sem cor de fundo conta com o branco
    ctl.GotFocus += delegate { Program.Diz("foco"); };
    var s = web.Settings;
    s.AreDevToolsEnabled = false; s.AreDefaultContextMenusEnabled = modoDesktop; s.IsStatusBarEnabled = false; s.IsZoomControlEnabled = false;
    s.AreBrowserAcceleratorKeysEnabled = modoDesktop; s.AreHostObjectsAllowed = false; s.IsWebMessageEnabled = false; s.AreDefaultScriptDialogsEnabled = false;
    s.IsPasswordAutosaveEnabled = false; s.IsGeneralAutofillEnabled = false; s.IsSwipeNavigationEnabled = false; s.IsPinchZoomEnabled = false;
    web.NavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e) {
      if (!Aceita(e.Uri)) { e.Cancel = true; Program.Diz("barrado"); } else { confirmou = 0; Program.Diz("indo"); }
    };
    web.DOMContentLoaded += delegate { Estado("pagina"); };
    web.HistoryChanged += delegate { Estado("historico"); };
    web.DocumentTitleChanged += delegate { Estado("historico"); };
    web.NavigationCompleted += delegate(object o, CoreWebView2NavigationCompletedEventArgs e) {
      if (e.IsSuccess) Estado("pagina"); else Program.Diz("falhou", e.WebErrorStatus.ToString());
    };
    web.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) {
      e.Handled = true; // "nova aba" pedida por um clique abre aqui; a que a página abre sozinha é propaganda
      if (e.IsUserInitiated && Aceita(e.Uri)) web.Navigate(e.Uri);
    };
    web.PermissionRequested += delegate(object o, CoreWebView2PermissionRequestedEventArgs e) {
      // tudo negado, menos o segundo download do mesmo site: o Orbitals já pergunta em cada um
      var baixa = hosts[0] == "*" && e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads;
      e.State = baixa ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
      e.SavesInProfile = false; e.Handled = true;
    };
    web.LaunchingExternalUriScheme += delegate(object o, CoreWebView2LaunchingExternalUriSchemeEventArgs e) { e.Cancel = true; };
    web.ServerCertificateErrorDetected += delegate(object o, CoreWebView2ServerCertificateErrorDetectedEventArgs e) { e.Action = CoreWebView2ServerCertificateErrorAction.Cancel; };
    web.BasicAuthenticationRequested += delegate(object o, CoreWebView2BasicAuthenticationRequestedEventArgs e) { e.Cancel = true; };
    web.WindowCloseRequested += delegate { Program.Diz("fechou"); };
    web.ProcessFailed += delegate(object o, CoreWebView2ProcessFailedEventArgs e) {
      if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited || e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
        Program.Diz("caiu", e.ProcessFailedKind + " " + e.Reason + " " + e.ExitCode);
    };
    web.ScriptDialogOpening += delegate(object o, CoreWebView2ScriptDialogOpeningEventArgs e) {
      if (e.Kind != CoreWebView2ScriptDialogKind.Confirm) { if (e.Kind != CoreWebView2ScriptDialogKind.Prompt) e.Accept(); return; }
      if (++confirmou > 4) return; // página que repete a pergunta sem fim: vale como não
      var d = e.GetDeferral();
      Pergunta(delegate(bool sim) { if (sim) e.Accept(); d.Complete(); }, "confirma", e.Message.Length > 300 ? e.Message.Substring(0, 300) : e.Message, "", "");
    };
    web.DownloadStarting += delegate(object o, CoreWebView2DownloadStartingEventArgs e) {
      e.Handled = true;
      if (hosts[0] != "*" || perguntas.Count > 0) { e.Cancel = true; return; } // uma pergunta por vez
      var d = e.GetDeferral(); var op = e.DownloadOperation; Uri u;
      var de = Uri.TryCreate(web.Source, UriKind.Absolute, out u) ? u.Host : "";
      var nome = Path.GetFileName(e.ResultFilePath);
      Pergunta(delegate(bool sim) {
        if (!sim) e.Cancel = true;
        else {
          baixando++;
          Program.Diz("baixando", nome);
          op.StateChanged += delegate {
            if (op.State == CoreWebView2DownloadState.InProgress) return;
            baixando--;
            Program.Diz("baixou", op.State == CoreWebView2DownloadState.Completed ? "1" : "0", nome);
            if (saindo && baixando == 0) Close();
          };
        }
        d.Complete();
      }, "baixar", nome, de, op.TotalBytesToReceive.HasValue ? op.TotalBytesToReceive.Value.ToString() : "");
    };
    // o controle é lido pelo Orbitals: sem isto cada botão valeria duas vezes na página
    var nada = web.AddScriptToExecuteOnDocumentCreatedAsync("try{Object.defineProperty(Navigator.prototype,'getGamepads',{value:function(){return[]}})}catch(e){}");
    nada = web.CallDevToolsProtocolMethodAsync("Emulation.setFocusEmulationEnabled", "{\"enabled\":true}");
  }
  void Estado(string qual) { Program.Diz(qual, web.CanGoBack ? "1" : "0", web.CanGoForward ? "1" : "0", web.Source, web.DocumentTitle); }
  void Pergunta(Action<bool> r, string tipo, string texto, string de, string bytes) {
    var id = (++seq).ToString();
    perguntas[id] = r;
    Program.Diz("pergunta", id, tipo, texto, de, bytes);
  }

  void Encaixa() {
    if (!IsWindow(dono)) { Close(); return; }
    RECT r; var p = new POINT();
    if (!GetClientRect(dono, out r) || !ClientToScreen(dono, ref p) || r.R < 2 || r.B < 2) return; // minimizada
    int topo = 0;
    if (modoDesktop) {
      uint dpi = 96;
      try { dpi = GetDpiForWindow(dono); } catch (EntryPointNotFoundException) { }
      if (dpi < 96) dpi = 96;
      topo = (int)Math.Round(44.0 * dpi / 96.0);
    }
    var novo = new Rectangle(p.X, p.Y + topo, r.R, Math.Max(1, r.B - topo));
    if (novo == atual) return;
    atual = novo;
    SetWindowPos(Handle, IntPtr.Zero, novo.X, novo.Y, novo.Width, novo.Height, 0x0010 | 0x0004); // sem ativar, sem mudar a ordem
    if (ctl != null) ctl.Bounds = new Rectangle(0, 0, novo.Width, novo.Height);
  }

  void Le() {
    var ent = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    string l;
    while ((l = ent.ReadLine()) != null) {
      var c = l.Split(new[] { '\t' }, 4);
      try { BeginInvoke(new Action<string[]>(Faz), new object[] { c }); } catch (InvalidOperationException) { return; }
    }
    Environment.Exit(0);
  }

  async void Faz(string[] c) {
    try {
      switch (c[0]) {
        case "cdp":
          try { Program.Diz("r", c[1], await web.CallDevToolsProtocolMethodAsync(c[2], c[3])); }
          catch (Exception e) { Program.Diz("x", c[1], e.Message); }
          break;
        case "abre": if (Aceita(c[1])) web.Navigate(c[1]); else Program.Diz("barrado"); break;
        case "mostra":
          querVer = c[1] == "1";
          if (querVer) { atual = Rectangle.Empty; Encaixa(); }
          Visible = querVer;
          if (querVer && modoDesktop) { Activate(); if (ctl != null) ctl.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }
          break;
        case "volta": web.GoBack(); break;
        case "avanca": web.GoForward(); break;
        case "recarrega": web.Reload(); break;
        case "devolve": if (!modoDesktop) SetForegroundWindow(dono); break;
        case "responde": Action<bool> r; if (perguntas.TryGetValue(c[1], out r)) { perguntas.Remove(c[1]); r(c[2] == "1"); } break;
        case "limpa": await web.Profile.ClearBrowsingDataAsync(); Program.Diz("r", c[1], "{}"); break;
        case "sai": // download andando: a página some e a janela espera ele acabar
          saindo = true; Visible = false;
          foreach (var p in new List<Action<bool>>(perguntas.Values)) p(false);
          perguntas.Clear();
          if (baixando > 0) web.Navigate("about:blank"); else Close();
          break;
      }
    } catch (Exception e) { Program.Diz("aviso", c[0] + " " + e.GetType().Name); }
  }
}
