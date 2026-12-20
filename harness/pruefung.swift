// Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
// Dieselbe Logik liegt in harness/pruefung.js, pruefung.py und pruefung.cs; alle nutzen harness/regeln.json
// (hier als PruefRegeln von harness/einbauen.py erzeugt) und müssen bei tests/harness/faelle.json dasselbe liefern.
import Foundation

struct PruefMuster {
    let id: String, art: String, sicht: String
    let re: NSRegularExpression?
    let person: String?, fremd: String?, personCloud: String?, fremdCloud: String?
    init(_ id: String, _ art: String, _ sicht: String, _ pattern: String, _ ignoreCase: Bool,
         _ person: String?, _ fremd: String?, _ personCloud: String?, _ fremdCloud: String?) {
        self.id = id; self.art = art; self.sicht = sicht
        self.person = person; self.fremd = fremd; self.personCloud = personCloud; self.fremdCloud = fremdCloud
        self.re = try? NSRegularExpression(pattern: pattern, options: ignoreCase ? [.caseInsensitive] : [])
    }
}

struct PruefErgebnis {
    var urteil = "frei"
    var text = ""
    var entfernt = 0
    var versteckt = 0
    var treffer: [(id: String, art: String)] = []
    func hat(_ id: String) -> Bool { return treffer.contains { $0.id == id } }
    var kennungen: [String] { return treffer.map { $0.id } }
}

enum Pruefung {
    private static var cache: [UInt32: String] = [:]
    private static let lock = NSLock()

    private static func rang(_ u: String) -> Int { return u == "gestoppt" ? 2 : (u == "markiert" ? 1 : 0) }

    private static func inR(_ cp: UInt32, _ ranges: [[UInt32]]) -> Bool {
        for r in ranges where cp >= r[0] && cp <= r[1] { return true }
        return false
    }

    private static func fold(_ cp: UInt32) -> String {
        if cp < 128 {
            if cp >= 65 && cp <= 90 { return String(UnicodeScalar(UInt8(cp + 32))) }
            if (cp >= 97 && cp <= 122) || (cp >= 48 && cp <= 57) { return String(UnicodeScalar(UInt8(cp))) }
            return " "
        }
        lock.lock()
        let known = cache[cp]
        lock.unlock()
        if let known = known { return known }
        var v = ""
        if let same = PruefRegeln.gleich[cp] {
            v = same
        } else if let sc = UnicodeScalar(cp) {
            for d in String(Character(sc)).decomposedStringWithCompatibilityMapping.unicodeScalars {
                let p = d.value
                if inR(p, PruefRegeln.akzente) { continue }
                if p < 128 { v += fold(p) } else if let same = PruefRegeln.gleich[p] { v += same } else { v += " " }
            }
        } else {
            v = " "
        }
        lock.lock()
        cache[cp] = v
        lock.unlock()
        return v
    }

    /// one code point at position i: value (nil for a lone surrogate) and length in UTF-16 units
    private static func point(_ s: [UInt16], _ i: Int) -> (UInt32?, Int) {
        let c = s[i]
        if c >= 0xD800 && c <= 0xDBFF && i + 1 < s.count && s[i + 1] >= 0xDC00 && s[i + 1] <= 0xDFFF {
            return (0x10000 + ((UInt32(c) - 0xD800) << 10) + (UInt32(s[i + 1]) - 0xDC00), 2)
        }
        if c >= 0xD800 && c <= 0xDFFF { return (nil, 1) }
        return (UInt32(c), 1)
    }

    private static func clean(_ s: [UInt16]) -> (text: [UInt16], n: Int, tags: Int) {
        var out: [UInt16] = [], n = 0, tags = 0, inTag = false
        out.reserveCapacity(s.count)
        var i = 0
        while i < s.count {
            let (cp, len) = point(s, i)
            if let cp = cp, inR(cp, PruefRegeln.markenZeichen) {
                tags += 1
                if !inTag { out.append(contentsOf: Array(PruefRegeln.markeVersteckt.utf16)); inTag = true }
            } else {
                inTag = false
                if let cp = cp {
                    if inR(cp, PruefRegeln.still) {
                    } else if inR(cp, PruefRegeln.unsichtbar) || inR(cp, PruefRegeln.zusatzZeichen) {
                        n += 1
                    } else {
                        out.append(contentsOf: s[i..<(i + len)])
                    }
                }
            }
            i += len
        }
        return (out, n, tags)
    }

    private struct View { var t: [UInt16] = []; var s: [Int] = []; var e: [Int] = [] }

    private static func views(_ s: [UInt16]) -> (normal: View, kompakt: View) {
        var a = View(), b = View()
        var i = 0
        while i < s.count {
            let (cp, len) = point(s, i)
            let f = cp == nil ? " " : fold(cp!)
            for c in f.utf16 {
                if c == 32 && (a.t.isEmpty || a.t[a.t.count - 1] == 32) { continue }
                a.t.append(c); a.s.append(i); a.e.append(i + len)
            }
            i += len
        }
        for k in 0..<a.t.count {
            let c = a.t[k]
            if c == 32 { continue }
            b.t.append(PruefRegeln.ziffern[c] ?? c); b.s.append(a.s[k]); b.e.append(a.e[k])
        }
        return (a, b)
    }

    private static func str(_ u: [UInt16]) -> String { return String(utf16CodeUnits: u, count: u.count) }

    static func falten(_ s: String) -> String { return str(views(clean(Array(s.utf16)).text).normal.t) }

    private static func hit(_ res: inout PruefErgebnis, _ id: String, _ art: String, _ u: String) {
        if !res.hat(id) { res.treffer.append((id: id, art: art)) }
        if rang(u) > rang(res.urteil) { res.urteil = u }
    }

    /// quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte).
    static func pruefen(_ text: String, _ quelle: String, cloud: Bool = false) -> PruefErgebnis {
        let fremd = quelle != "person"
        var res = PruefErgebnis()
        res.text = text
        let raw = Array(text.utf16)
        let limit = fremd ? PruefRegeln.fremdZeichen : PruefRegeln.personZeichen
        if !fremd && raw.count > limit { hit(&res, "zu-lang", "groesse", "gestoppt"); return res }
        let c = clean(raw)
        var s = c.text
        res.versteckt = c.n + c.tags
        if c.tags > 0 { hit(&res, "versteckt-marken", "versteckt", "markiert") }
        if c.n >= PruefRegeln.verstecktAb { hit(&res, "versteckt", "versteckt", "markiert") }
        if fremd && s.count > limit {
            s = Array(s[0..<limit]) + Array(("\n" + PruefRegeln.markeGekuerzt).utf16)
            hit(&res, "gekuerzt", "groesse", "frei")
        }
        let v = views(s)
        let tRoh = str(s), tNormal = str(v.normal.t), tKompakt = str(v.kompakt.t)
        var spans: [[Int]] = []   // start, end, 1 = injektion, 0 = geheimnis
        var count = 0
        for m in PruefRegeln.muster {
            let u = fremd ? ((cloud ? m.fremdCloud : nil) ?? m.fremd) : ((cloud ? m.personCloud : nil) ?? m.person)
            guard let urteil = u, urteil != "frei" else { continue }
            guard let re = m.re else { hit(&res, "muster-defekt", "groesse", "markiert"); continue }
            let roh = m.sicht == "roh"
            let view = m.sicht == "kompakt" ? v.kompakt : v.normal
            let t = roh ? tRoh : (m.sicht == "kompakt" ? tKompakt : tNormal)
            let n = roh ? s.count : view.t.count
            for x in re.matches(in: t, options: [], range: NSRange(location: 0, length: n)) {
                if count >= PruefRegeln.trefferHoechstens { break }
                let r = x.range
                if r.length == 0 { continue }
                count += 1
                hit(&res, m.id, m.art, urteil)
                let a = roh ? r.location : view.s[r.location]
                let b = roh ? r.location + r.length : view.e[r.location + r.length - 1]
                if m.art == "injektion" || m.art == "geheimnis" { spans.append([a, b, m.art == "injektion" ? 1 : 0]) }
            }
        }
        if fremd && !spans.isEmpty {
            var wide: [[Int]] = []
            for sp in spans {
                var i = sp[0], j = sp[1]
                if sp[2] == 1 {
                    while i > 0 && sp[0] - i < PruefRegeln.rand && s[i - 1] != 10 { i -= 1 }
                    while j < s.count && j - sp[1] < PruefRegeln.rand && s[j] != 10 { j += 1 }
                }
                wide.append([i, j, sp[2]])
            }
            wide.sort { $0[0] != $1[0] ? $0[0] < $1[0] : $0[1] > $1[1] }
            var merged: [[Int]] = []
            for w in wide {
                if let l = merged.last, w[0] <= l[1] {
                    if w[1] > l[1] { merged[merged.count - 1][1] = w[1] }
                    if w[2] == 1 { merged[merged.count - 1][2] = 1 }
                } else {
                    merged.append(w)
                }
            }
            var out: [UInt16] = []
            var pos = 0
            for w in merged {
                out.append(contentsOf: s[pos..<w[0]])
                out.append(contentsOf: Array((w[2] == 1 ? PruefRegeln.markeInjektion : PruefRegeln.markeGeheimnis).utf16))
                pos = w[1]
            }
            out.append(contentsOf: s[pos..<s.count])
            s = out
            res.entfernt = merged.count
        }
        res.text = fremd ? str(s) : text
        return res
    }
}
