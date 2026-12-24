// Nur für tests/spur_faelle.py: spielt die Schritte aus der Datei mit windows/app/Spur.cs nach. Aufruf: <Fälle> <Ordner> <Ergebnis>
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Rosetta;

static class Program
{
    static object Wert(JsonElement e)
    {
        switch (e.ValueKind)
        {
            case JsonValueKind.String: return e.GetString();
            case JsonValueKind.True: return true;
            case JsonValueKind.False: return false;
            case JsonValueKind.Number: int i; long l; if (e.TryGetInt32(out i)) return i; if (e.TryGetInt64(out l)) return l; return e.GetDouble();
            case JsonValueKind.Array: return e.EnumerateArray().Select(Wert).ToArray();
            case JsonValueKind.Object: return e.EnumerateObject().ToDictionary(p => p.Name, p => Wert(p.Value));
            default: return null;
        }
    }
    static int Main(string[] a)
    {
        var aus = new List<object>(); var live = new List<string>(); var jetzt = DateTime.MinValue; var zufall = "";
        var spur = new Spur(a[1], z => live.Add(z)) { Jetzt = () => jetzt, Zufall = () => zufall };
        var inh = new SpurInhalte(Path.Combine(a[1], "inhalte")) { Jetzt = () => jetzt };
        SpurLauf lauf = null;
        foreach (var e in JsonDocument.Parse(File.ReadAllText(a[0])).RootElement.EnumerateArray())
        {
            var s = (Dictionary<string, object>)Wert(e);
            Func<string, string> t = k => s.ContainsKey(k) ? (string)s[k] : "";
            var d = s.ContainsKey("daten") ? (Dictionary<string, object>)s["daten"] : new Dictionary<string, object>();
            var von = t("von") == "" ? "app" : t("von");
            if (t("zeit") != "") jetzt = DateTime.Parse(t("zeit"), null, System.Globalization.DateTimeStyles.AdjustToUniversal);
            if (t("zufall") != "") zufall = t("zufall");
            object r = "ok";
            try
            {
                switch (t("tu"))
                {
                    case "beginn": lauf = spur.Beginn(d); r = lauf.Id; break;
                    case "start": r = spur.Start(lauf, t("art"), d, von); break;
                    case "ende": spur.Ende(lauf, (int)s["nr"], d); break;
                    case "eintrag": r = spur.Eintrag(lauf, t("art"), d, von); break;
                    case "schluss": var x = spur.Schluss(lauf, d); r = new object[] { x["lauf"], x["schritte"], x["summe"] }; break;
                    case "aufraeumen": r = spur.Aufraeumen((int)s["monate"]); break;
                    case "datei": var p = Path.Combine(a[1], t("name")); Directory.CreateDirectory(Path.GetDirectoryName(p)); File.AppendAllText(p, t("text")); break;
                    case "inhalt": r = inh.Anhaengen(t("zeile")); break;
                    case "inhaltLesen": r = inh.Lesen(t("lauf")); break;
                    case "inhaltAufraeumen": r = inh.Aufraeumen((bool)s["alles"]); break;
                }
            }
            catch (SpurFehler) { r = "SpurFehler"; }
            aus.Add(r);
        }
        File.WriteAllText(a[2], JsonSerializer.Serialize(new Dictionary<string, object> { { "aus", aus }, { "live", live } }));
        return 0;
    }
}
