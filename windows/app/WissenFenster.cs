// Rosetta für Windows: Anbindung der Wissensbasis an das Fenster (Nachricht „wissen“ der Oberfläche). Die Regeln stehen in Wissen.cs.
using System.Collections.Generic;
using System.Linq;
using System.Windows.Forms;

namespace Rosetta
{
    partial class MainForm
    {
        void WissenNachricht(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var op = Json.Str(body, "op");
            Dictionary<string, object> res;
            if (op == "lesen") res = Wissen.Lesen(dataDir);
            else if (op == "speichern") res = Wissen.Speichern(dataDir, body.ContainsKey("name") ? body["name"] as string : null, body.ContainsKey("content") ? body["content"] as string : null);
            else if (op == "loeschen") res = Wissen.Loeschen(dataDir, body.ContainsKey("name") ? body["name"] as string : null);
            else if (op == "datei") res = WissenDatei();
            else res = new Dictionary<string, object> { { "ok", false }, { "fehler", "unbekannt" } };
            Js("window.__appWissen&&window.__appWissen(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }

        // The person picks one file. Rosetta reads it, nothing more: no copy is kept, nothing is opened or run.
        Dictionary<string, object> WissenDatei()
        {
            using (var dlg = new OpenFileDialog { Title = Tr("Datei ins Wissen aufnehmen", "Add a file to the knowledge base"), Multiselect = false,
                Filter = Tr("PDF, Word, Excel, PowerPoint, Text", "PDF, Word, Excel, PowerPoint, text") + "|" + string.Join(";", Wissen.Arten.Select(x => "*." + x)) })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return new Dictionary<string, object> { { "ok", false }, { "abgebrochen", true } };
                return Wissen.Datei(dlg.FileName);
            }
        }
    }
}
