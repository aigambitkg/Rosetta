using System.Collections.Generic;
using System.IO;
using System.Text.Encodings.Web;
using System.Text.Json;
using Rosetta;

static class Program
{
    static int Main(string[] args)
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(args[0]));
        var all = new List<object>();
        foreach (var f in doc.RootElement.GetProperty("faelle").EnumerateArray())
        {
            bool cloud = f.TryGetProperty("cloud", out var c) && c.GetBoolean();
            var r = Pruefung.Pruefen(f.GetProperty("text").GetString(), f.GetProperty("quelle").GetString(), cloud);
            var hits = new List<object>();
            foreach (var t in r.Treffer) hits.Add(new Dictionary<string, string> { { "id", t[0] }, { "art", t[1] } });
            all.Add(new Dictionary<string, object> { { "urteil", r.Urteil }, { "treffer", hits }, { "text", r.Text }, { "entfernt", r.Entfernt }, { "versteckt", r.Versteckt } });
        }
        File.WriteAllText(args[1], JsonSerializer.Serialize(all, new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
        return 0;
    }
}
