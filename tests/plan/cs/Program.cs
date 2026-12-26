// Nur für tests/plan_faelle.py: spielt die Fälle mit windows/app/Plan.cs nach. Aufruf: <Fälle> <Ergebnis>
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
            case JsonValueKind.Number: int i; if (e.TryGetInt32(out i)) return i; return e.GetDouble();
            case JsonValueKind.Array: return e.EnumerateArray().Select(Wert).ToArray();
            case JsonValueKind.Object: return e.EnumerateObject().ToDictionary(p => p.Name, p => Wert(p.Value));
            default: return null;
        }
    }
    static string Tu(Plan p, object[] o)
    {
        int nr; string g; var a = o.Length > 1 ? o[1] : null; var b = o.Length > 2 ? o[2] : null;
        switch ((string)o[0])
        {
            case "plan": List<PlanSchritt> s; g = p.Lesen(a, out s); if (g != "") return g; p.Setzen(s); return string.Join(" ", Plan.Liste(s));
            case "vorab": return p.Vorab((string)a);
            case "nehmen": g = p.Nehmen((string)a, (string)b, out nr); return nr + "|" + g;
            case "frei": g = p.FreiNutzen((string)a, (string)b, out nr); return nr + "|" + g;
            case "fertig": p.Fertig((int)a, (bool)b); return "";
            case "halt": return p.Halt((int)a) ? "ja" : "nein";
            case "weiter": p.HaltWeiter((int)a); return "";
            case "zaehlen": for (var i = 0; i < (int)b; i++) p.Zaehlen((string)a); return "";
            case "grenze": return p.Grenze((int)a);
            case "verlaengern": p.Verlaengern((string)a, (int)b); return "";
            default: return p.Nummer + " " + p.Abgewiesen + " " + (p.Erfuellt() ? "erfuellt" : "offen") + " " + string.Join(" ", p.Abgleich());
        }
    }
    static int Main(string[] a)
    {
        var aus = JsonDocument.Parse(File.ReadAllText(a[0])).RootElement.EnumerateArray().Select(f =>
        {
            var p = new Plan(f.GetProperty("pflicht").GetBoolean());
            return f.GetProperty("ops").EnumerateArray().Select(o => Tu(p, (object[])Wert(o))).ToArray();
        }).ToArray();
        File.WriteAllText(a[1], JsonSerializer.Serialize(new { aus, grund = Plan.Grund }));
        return 0;
    }
}
