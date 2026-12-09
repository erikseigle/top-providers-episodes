import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = "https://topproviders.com/podcast";

// The site's own specialty labels mapped to the vertical names used in the sales doc.
const VERTICALS = {
  "Acupuncturist": "Acupuncture",
  "Aesthetic Nurse Injector": "Aesthetic Nurse Injector",
  "Aesthetics": "Aesthetics (Esthetician)",
  "Audiologist": "Audiology",
  "Certified Nurse-Midwife": "Certified Nurse-Midwife (Med Spa)",
  "Chiropractic": "Chiropractic",
  "Clinical Nutritionist": "Clinical Nutrition",
  "Dentistry": "Dentistry",
  "Dermatology": "Dermatology",
  "Family Medicine": "Family Medicine",
  "Family Nurse Practitioner": "Family Nurse Practitioner",
  "Functional Medicine": "Functional Medicine (MD)",
  "Functional Medicine Practitioner": "Functional Medicine Practitioner",
  "General Surgeon": "General Surgery",
  "Hearing": "Hearing Instrument Specialist",
  "Internal Medicine": "Internal Medicine",
  "Massage Therapy": "Massage Therapy",
  "Muscle Activation Techniques Specialist": "Muscle Activation Techniques",
  "Myofunctional Therapy": "Myofunctional Therapy",
  "Naturopathic Doctor": "Naturopathic Medicine",
  "Neurology": "Neurology",
  "Optometrist": "Optometry",
  "Physical Therapy": "Physical Therapy",
  "Plastic Surgery": "Plastic Surgery",
  "Podiatry": "Podiatry",
  "Psychiatric Nurse Practitioner": "Psychiatric Nurse Practitioner",
  "Psychiatrist": "Psychiatry",
  "Veterinary": "Veterinary",
};

const MONTHS = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

function unescapeHtml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

function clean(s) {
  return unescapeHtml(s.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function pick(block, re) {
  const m = re.exec(block);
  return m ? m[1] : "";
}


function parse(html) {
  const start = html.indexOf('<div class="eps">');
  if (start < 0) return [];
  const body = html.slice(start).split('<div class="invite-card">')[0];
  const blocks = body.split('<div class="ep">').slice(1);
  const out = [];
  for (const blk of blocks) {
    const slug = pick(blk, /<h3><a href="\/podcast\/([^"]+)"/);
    const dateText = clean(pick(blk, /class="date">([\s\S]*?)<\/span>/));
    const dm = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(dateText);
    if (!slug || !dm || !MONTHS[dm[1]]) continue;
    const d = dm[3] + "-" + MONTHS[dm[1]] + "-" + dm[2].padStart(2, "0");
    const spec = clean(pick(blk, /class="spec">([\s\S]*?)<\/span>/));
    const title = clean(pick(blk, /<h3><a[^>]*>([\s\S]*?)<\/a>/));
    const when = clean(pick(blk, /class="when">([\s\S]*?)<\/div>/));
    const u = when.split(" · ")[0];
    const isMulti = /class="sub multi"/.test(blk);
    let n = "";
    let r = "";
    let p = "";
    let c = "";
    if (isMulti) {
      const text = clean(pick(blk, /class="sub multi">[\s\S]*?<span>([\s\S]*?)<\/span>\s*<\/div>/)).replace(/^with /, "");
      const [names, rest = ""] = text.split(" · ");
      n = names.replace(/,\s*[^,]*$/, (m) => (/\b(specialists?|dentists?|doctors?|chiropractors?|surgeons?|therapists?)\b/i.test(m) ? "" : m));
      const alt = clean(pick(blk, /alt="Episode thumbnail: ([^"]*)"/));
      const ai = alt.lastIndexOf(", ");
      r = ai >= 0 ? alt.slice(ai + 2) : "";
      const parts = rest.split(", ");
      c = parts.length > 1 ? parts[parts.length - 1] : "";
      p = parts.length > 1 ? parts.slice(0, -1).join(", ") : rest;
    } else {
      const sub = clean(pick(blk, /class="sub">([\s\S]*?)<\/div>/)).replace(/^with /, "");
      const [name, tail = ""] = sub.split(" · ");
      n = name;
      const parts = tail.split(", ");
      r = parts[0] || "";
      c = parts.length > 1 ? parts[parts.length - 1] : "";
      p = parts.length > 2 ? parts.slice(1, -1).join(", ") : "";
    }
    const img = pick(blk, /<img src="([^"]+)" alt="Episode thumbnail/);
    const i = img ? (img.startsWith("/") ? "https://topproviders.com" + img : img) : "";
    out.push({ s: slug, d, v: VERTICALS[spec] || spec, n, r, p, c, t: title, u, i });
  }
  return out;
}


const res = await fetch(SOURCE, {
  headers: { "user-agent": "Mozilla/5.0 (compatible; TopProvidersEpisodeList/1.0)", accept: "text/html" },
});
if (!res.ok) throw new Error("source returned " + res.status);
const episodes = parse(await res.text());
if (episodes.length === 0) throw new Error("no episodes parsed");
// Guard against a partial page: never shrink the list by a lot.
let prev = 0;
try { prev = JSON.parse(readFileSync("episodes.json", "utf8")).count || 0; } catch {}
if (prev && episodes.length < prev * 0.8) throw new Error("parsed " + episodes.length + " episodes, previously " + prev + "; refusing to overwrite");
let old = null;
try { old = JSON.parse(readFileSync("episodes.json", "utf8")); } catch {}
if (old && JSON.stringify(old.episodes) === JSON.stringify(episodes)) {
  console.log("No change (" + episodes.length + " episodes).");
} else {
  writeFileSync("episodes.json", JSON.stringify({ fetchedAt: new Date().toISOString(), count: episodes.length, episodes }, null, 1) + "\n");
  console.log("Wrote " + episodes.length + " episodes.");
}
