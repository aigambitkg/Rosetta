// Nur für tests/wissen_faelle.py: spielt die Schritte aus der Datei mit windows/app/Wissen.cs nach. Aufruf: <Fälle> <Datenordner> <Ergebnis>
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Rosetta;

static class Program
{
    static string S(JsonElement e, string k) { JsonElement v; return e.TryGetProperty(k, out v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null; }
    static int Main(string[] a)
    {
        var aus = new List<object>();
        foreach (var e in JsonDocument.Parse(File.ReadAllText(a[0])).RootElement.EnumerateArray())
        {
            var op = S(e, "op"); JsonElement mal;
            var content = e.TryGetProperty("mal", out mal) ? new string('x', mal.GetInt32()) : S(e, "content");
            if (op == "name") aus.Add(Wissen.NameOk(S(e, "name")));
            else if (op == "speichern") aus.Add(Wissen.Speichern(a[1], S(e, "name"), content));
            else if (op == "loeschen") aus.Add(Wissen.Loeschen(a[1], S(e, "name")));
            else if (op == "lesen") aus.Add(Wissen.Lesen(a[1]));
            else if (op == "datei") aus.Add(Wissen.Datei(Path.Combine(a[1], S(e, "pfad"))));
        }
        File.WriteAllText(a[2], JsonSerializer.Serialize(aus));
        return 0;
    }
}
