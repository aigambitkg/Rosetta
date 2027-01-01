// Rosetta für Windows: automatische Updates (gleiche Regeln wie linux/rosetta_update.py und app/Rosetta.swift).
// Nur wenn die Person "Neue Versionen anzeigen" eingeschaltet hat: rosetta-update.json aus dem neuesten GitHub-Release holen
// (ohne Cookies, ohne Version, ohne Kennung), Signatur (ECDSA P-256) mit dem eingebauten Schlüssel prüfen, nur höhere
// Versionen annehmen, Setup nur von github.com/aigambitkg/Rosetta laden, Größe und SHA-256 prüfen, erst nach Klick
// installieren (Setup still, ohne Administratorrechte, danach Neustart). Abschaltbar für die IT: ROSETTA_UPDATES=aus
// oder Gruppenrichtlinie HKLM\Software\Policies\Rosetta, Wert "Updates" = "aus".
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Rosetta
{
    partial class MainForm
    {
        // Öffentlicher Rosetta-Update-Schlüssel (Base64, 65 Byte). Leer = Updates abgeschaltet. Setzt pakete/update_signieren.py.
        static readonly string UpdateKey = "BFssV9KJnOKqTsvyTCk45CapNJbohtWKn9mi06FzZ2jKdf4Xzt/h7ucAk28wQxszlR9LRA2JAibxjrFLRKFJ60Y=";
        const string UpdateRepo = "https://github.com/aigambitkg/Rosetta";
        const string UpdateManifestUrl = UpdateRepo + "/releases/latest/download/rosetta-update.json";
        static readonly string[] UpdateHosts = { "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com" };
        const int UpdateManifestLimit = 64 * 1024;
        const long UpdateFileLimit = 400L * 1024 * 1024;
        // two spellings: YYYY.MM.DD.N (date, until now) and YYYYVx.y (new, e.g. 2027V0.36); the new one always ranks higher
        static readonly Regex UpdVersion = new Regex(@"^(?:[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,3}|[0-9]{4}V[0-9]{1,3}\.[0-9]{1,3})\z");
        static readonly Regex UpdVForm = new Regex(@"^v?([0-9]{4})V([0-9]{1,3})\.([0-9]{1,3})\z");
        static readonly Regex UpdName = new Regex(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$");
        static readonly Regex UpdSha = new Regex(@"^[0-9a-f]{64}$");
        static readonly HttpClient UpdHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = TimeSpan.FromMinutes(10) };
        Dictionary<string, object> updOffer;
        string updReadyPath, updReadyVersion;

        class UpdateFehler : Exception { public UpdateFehler(string m) : base(m) { } }

        static bool UpdLocked()
        {
            // Umgebungsvariable oder Gruppenrichtlinie (Registry: HKLM bzw. HKCU\Software\Policies\Rosetta, Wert "Updates" = aus)
            var vals = new List<string> { Environment.GetEnvironmentVariable("ROSETTA_UPDATES") ?? "" };
            try { vals.Add(Convert.ToString(Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\Software\Policies\Rosetta", "Updates", "")) ?? ""); } catch { }
            try { vals.Add(Convert.ToString(Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Policies\Rosetta", "Updates", "")) ?? ""); } catch { }
            return vals.Any(x => { var v = x.Trim().ToLowerInvariant(); return v == "aus" || v == "off" || v == "0" || v == "nein" || v == "no"; });
        }
        Dictionary<string, object> UpdCfg()
        {
            return Json.Sub(config, "updates") ?? new Dictionary<string, object>();
        }
        void UpdCfgSet(string key, object value)
        {
            var u = UpdCfg(); u[key] = value; config["updates"] = u; SaveConfig();
        }
        Dictionary<string, object> UpdateState(Dictionary<string, object> extra = null)
        {
            var u = UpdCfg(); var locked = UpdLocked();
            var st = new Dictionary<string, object> { { "an", Json.True(u, "an") && !locked }, { "gefragt", Json.True(u, "gefragt") },
                { "gesperrt", locked ? "verwaltung" : "" }, { "letzte", Json.Str(u, "letzte") } };
            if (extra != null) foreach (var kv in extra) st[kv.Key] = kv.Value;
            return st;
        }
        void UpdReply(Dictionary<string, object> extra = null)
        {
            Js("window.__appUpdate&&window.__appUpdate(" + Json.Enc(UpdateState(extra)) + ");");
        }
        static Dictionary<string, object> D(params object[] kv)
        {
            var d = new Dictionary<string, object>();
            for (int i = 0; i + 1 < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1];
            return d;
        }

        void UpdateMessage(string kind, Dictionary<string, object> body)
        {
            switch (kind)
            {
                case "updateSet":
                    if (UpdLocked()) { UpdReply(); return; }
                    var on = Json.True(body, "an");
                    UpdCfgSet("an", on); UpdCfgSet("gefragt", true);
                    if (!on) { updOffer = null; UpdReply(D("status", "", "angebot", null)); } else UpdReply();
                    break;
                case "updateAsked": UpdCfgSet("gefragt", true); break;
                case "updateCheck": _ = UpdateCheck(); break;
                case "updateDownload": _ = UpdateDownload(Json.Str(body, "version")); break;
                case "updateApply": UpdateApply(Json.Str(body, "version")); break;
            }
        }

        // ---------- checks ----------
        static int[] VersionParts(string s)
        {
            var nums = Regex.Matches(s ?? "", @"\d+").Cast<Match>().Take(4).Select(m => { int n; int.TryParse(m.Value, out n); return n; }).ToList();
            while (nums.Count < 4) nums.Add(0);
            return nums.ToArray();
        }
        static int[] VersionKey(string s)
        {
            var m = UpdVForm.Match((s ?? "").Trim());
            if (m.Success) return new[] { 1, int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value), 0 };
            var p = VersionParts(s);
            return new[] { 0, p[0], p[1], p[2], p[3] };
        }
        static bool Newer(string candidate, string current)
        {
            var a = VersionKey(candidate); var b = VersionKey(current);
            for (int i = 0; i < 5; i++) if (a[i] != b[i]) return a[i] > b[i];
            return false;
        }
        static string InstalledVersion()
        {
            try
            {
                var m = Regex.Match(File.ReadAllText(Path.Combine(AppDir, "rosetta.html"), Encoding.UTF8), "const COCKPIT_VERSION=\"([^\"]+)\"");
                return m.Success ? m.Groups[1].Value : "";
            }
            catch { return ""; }
        }
        static bool UpdAllowed(Uri u)
        {
            return u != null && u.Scheme == "https" && u.IsDefaultPort && string.IsNullOrEmpty(u.UserInfo)
                && UpdateHosts.Contains(u.Host.ToLowerInvariant());
        }
        static bool VerifySignature(byte[] message, byte[] sig)
        {
            var key = Convert.FromBase64String(UpdateKey);
            if (key.Length != 65 || key[0] != 4 || sig.Length != 64) return false;
            var p = new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = new ECPoint { X = key.Skip(1).Take(32).ToArray(), Y = key.Skip(33).Take(32).ToArray() } };
            try { using (var ec = ECDsa.Create(p)) return ec.VerifyData(message, sig, HashAlgorithmName.SHA256); }
            catch (CryptographicException) { return false; }
        }
        static string TextOf(object o, string lang)
        {
            var d = Json.Obj(o); var s = Json.Str(d, lang);
            return s.Length > 2000 ? s.Substring(0, 2000) : s;
        }
        // returns the offer, or null when the version is not newer
        static Dictionary<string, object> CheckManifest(byte[] raw, string current)
        {
            if (UpdateKey == "") throw new UpdateFehler("Updates sind in dieser Version noch nicht eingerichtet.");
            if (raw == null || raw.Length == 0 || raw.Length > UpdateManifestLimit) throw new UpdateFehler("Die Update-Datei ist zu groß oder leer.");
            string text; byte[] sig;
            try
            {
                var outer = Json.Obj(Json.Dec(new UTF8Encoding(false, true).GetString(raw)));
                text = outer != null && outer.ContainsKey("manifest") ? outer["manifest"] as string : null;
                sig = Convert.FromBase64String(Json.Str(outer, "signatur"));
                if (text == null) throw new FormatException();
            }
            catch (Exception) { throw new UpdateFehler("Die Update-Datei ist beschädigt."); }
            if (!VerifySignature(Encoding.UTF8.GetBytes(text), sig)) throw new UpdateFehler("Die Update-Datei ist nicht von Rosetta signiert. Es wird nichts installiert.");
            Dictionary<string, object> m;
            try { m = Json.Obj(Json.Dec(text)); } catch (Exception) { throw new UpdateFehler("Die Update-Datei ist beschädigt."); }
            if (m == null || Json.Str(m, "produkt") != "rosetta" || Json.Str(m, "format") != "1") throw new UpdateFehler("Die Update-Datei passt nicht zu Rosetta.");
            var ver = Json.Str(m, "version");
            if (!UpdVersion.IsMatch(ver)) throw new UpdateFehler("Die Update-Datei nennt keine gültige Version.");
            if (!Newer(ver, current)) return null;
            var f = Json.Sub(Json.Sub(m, "dateien"), "windows");
            if (f == null) throw new UpdateFehler("Für dieses System gibt es in der neuen Version keine Datei.");
            var name = Json.Str(f, "name"); var sha = Json.Str(f, "sha256"); long size;
            if (!UpdName.IsMatch(name) || name.Contains("..") || !UpdSha.IsMatch(sha) || !long.TryParse(Json.Str(f, "groesse"), out size) || size <= 0 || size > UpdateFileLimit)
                throw new UpdateFehler("Die Angaben zur Datei in der Update-Datei sind ungültig.");
            object notes, hint; m.TryGetValue("notizen", out notes); m.TryGetValue("hinweis", out hint);
            return D("version", ver, "datei", name, "sha256", sha, "groesse", size, "url", UpdateRepo + "/releases/download/v" + ver + "/" + name,
                "notizen", D("de", TextOf(notes, "de"), "en", TextOf(notes, "en")), "hinweis", D("de", TextOf(hint, "de"), "en", TextOf(hint, "en")),
                "datum", Json.Str(m, "datum").Length > 10 ? Json.Str(m, "datum").Substring(0, 10) : Json.Str(m, "datum"));
        }

        // ---------- network: only GitHub, redirects checked one by one ----------
        static async Task<HttpResponseMessage> UpdGet(string url)
        {
            var uri = new Uri(url);
            for (int i = 0; i < 6; i++)
            {
                if (!UpdAllowed(uri)) throw new UpdateFehler("Updates kommen nur von GitHub. Abgebrochen.");
                var req = new HttpRequestMessage(HttpMethod.Get, uri);
                req.Headers.TryAddWithoutValidation("User-Agent", "Rosetta");
                var res = await UpdHttp.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
                var code = (int)res.StatusCode;
                if (code >= 300 && code < 400 && res.Headers.Location != null)
                {
                    uri = res.Headers.Location.IsAbsoluteUri ? res.Headers.Location : new Uri(uri, res.Headers.Location);
                    res.Dispose();
                    continue;
                }
                if (code == 404) { res.Dispose(); throw new UpdateFehler("Für die neueste Version gibt es noch keine Update-Datei."); }
                if (code != 200) { res.Dispose(); throw new UpdateFehler("GitHub antwortet mit Fehler " + code + "."); }
                return res;
            }
            throw new UpdateFehler("Zu viele Weiterleitungen. Abgebrochen.");
        }

        async Task UpdateCheck()
        {
            if (UpdateKey == "" || !Json.True(UpdateState(), "an")) { UpdReply(D("status", "", "angebot", null)); return; }
            Dictionary<string, object> offer = null; string err = "";
            try
            {
                using (var res = await UpdGet(UpdateManifestUrl))
                using (var s = await res.Content.ReadAsStreamAsync())
                using (var ms = new MemoryStream())
                {
                    var buf = new byte[16384]; int n;
                    while ((n = await s.ReadAsync(buf, 0, buf.Length)) > 0) { ms.Write(buf, 0, n); if (ms.Length > UpdateManifestLimit) break; }
                    offer = CheckManifest(ms.ToArray(), InstalledVersion());
                }
            }
            catch (UpdateFehler ex) { err = ex.Message; }
            catch (Exception ex) { err = "Keine Verbindung zu GitHub (" + Cut(ex.Message, 100) + ")."; }
            UpdCfgSet("letzte", Iso());
            updOffer = offer;
            if (err != "") UpdReply(D("status", "fehler", "fehler", err, "angebot", null));
            else UpdReply(D("status", offer != null ? "neu" : "aktuell", "fehler", "", "angebot", offer));
        }

        static string Sha256File(string path)
        {
            using (var sha = SHA256.Create())
            using (var fs = File.OpenRead(path))
                return BitConverter.ToString(sha.ComputeHash(fs)).Replace("-", "").ToLowerInvariant();
        }

        async Task UpdateDownload(string version)
        {
            var offer = updOffer;
            if (offer == null || Json.Str(offer, "version") != version || !Json.True(UpdateState(), "an")) { UpdReply(D("status", "fehler", "fehler", "Bitte erst nach Updates suchen.")); return; }
            var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Rosetta", "update");
            var target = Path.Combine(folder, Json.Str(offer, "datei"));
            long size = Convert.ToInt64(offer["groesse"]);
            try
            {
                try { if (Directory.Exists(folder)) Directory.Delete(folder, true); } catch { }
                Directory.CreateDirectory(folder);
                using (var res = await UpdGet(Json.Str(offer, "url")))
                using (var s = await res.Content.ReadAsStreamAsync())
                using (var fs = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None))
                using (var sha = SHA256.Create())
                {
                    var buf = new byte[65536]; int n; long done = 0; long lastStep = -1;
                    while ((n = await s.ReadAsync(buf, 0, buf.Length)) > 0)
                    {
                        done += n;
                        if (done > size) throw new UpdateFehler("Die Datei ist größer als angekündigt. Abgebrochen.");
                        sha.TransformBlock(buf, 0, n, null, 0);
                        await fs.WriteAsync(buf, 0, n);
                        var pct = done * 100 / size;
                        if (pct / 5 != lastStep) { lastStep = pct / 5; UpdReply(D("status", "laedt", "fortschritt", pct)); }
                    }
                    sha.TransformFinalBlock(new byte[0], 0, 0);
                    var hex = BitConverter.ToString(sha.Hash).Replace("-", "").ToLowerInvariant();
                    if (done != size || hex != Json.Str(offer, "sha256")) throw new UpdateFehler("Die Prüfsumme stimmt nicht. Die Datei wurde gelöscht, nichts installiert.");
                }
                updReadyPath = target; updReadyVersion = version;
                UpdReply(D("status", "geladen", "version", version, "datei", Json.Str(offer, "datei"), "sha256", Json.Str(offer, "sha256")));
            }
            catch (Exception ex)
            {
                try { File.Delete(target); } catch { }
                UpdReply(D("status", "fehler", "fehler", ex is UpdateFehler ? ex.Message : "Laden abgebrochen (" + Cut(ex.Message, 100) + ")."));
            }
        }

        void UpdateApply(string version)
        {
            if (updReadyPath == null || updReadyVersion != version || !File.Exists(updReadyPath) || updOffer == null)
            { UpdReply(D("status", "fehler", "fehler", "Die geprüfte Datei fehlt. Bitte noch einmal installieren.")); return; }
            // checked once more right before it runs
            if (Sha256File(updReadyPath) != Json.Str(updOffer, "sha256"))
            { UpdReply(D("status", "fehler", "fehler", "Die Prüfsumme stimmt nicht mehr. Nichts installiert.")); return; }
            try
            {
                // /S: still, ohne Fragen; /NEUSTART: Rosetta nach dem Installieren wieder starten. Das Setup wartet, bis Rosetta beendet ist.
                Process.Start(new ProcessStartInfo(updReadyPath, "/S /NEUSTART") { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(updReadyPath) });
            }
            catch (Exception ex) { UpdReply(D("status", "fehler", "fehler", "Das Setup ließ sich nicht starten (" + Cut(ex.Message, 100) + ").")); return; }
            Application.Exit();
        }
    }
}
