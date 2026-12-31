#!/usr/bin/env python3
"""Download the World Bank fields and write one small JSON file per field into data/.

    python3 scripts/build_data.py              download everything and rebuild data/
    python3 scripts/build_data.py --raw DIR    build from saved API answers instead

Uses only the Python standard library. Exits with an error, and writes nothing,
if a field looks broken or has lost countries since the last build.
"""
import argparse, json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
API = "https://api.worldbank.org/v2/"
FIRST, LAST = 1960, 2025
YEARS = list(range(FIRST, LAST + 1))
MAX_LOST = 5  # stop if a field loses more countries than this

# code, topic, short name, unit shown after a value, decimals, options
#   log  : colour on a log scale (values spread over several powers of ten)
#   cap  : cap very tall columns at the 98th percentile (rare extreme years)
FIELDS = [
    ("NY.GDP.PCAP.PP.KD", "Economy", "Income per person", "$", 0, {"log": True, "note": "GDP per person, adjusted for local prices, in constant 2021 dollars."}),
    ("NY.GDP.MKTP.KD.ZG", "Economy", "Economic growth", "%", 1, {"cap": True, "note": "Yearly change in GDP, after inflation."}),
    ("SL.UEM.TOTL.ZS", "Economy", "Unemployment", "%", 1, {"note": "Share of the labour force without work. ILO modelled estimates."}),
    ("FP.CPI.TOTL.ZG", "Economy", "Inflation", "%", 1, {"cap": True, "note": "Yearly change in consumer prices."}),
    ("SI.POV.GINI", "Economy", "Inequality", "", 1, {"note": "Gini index of income or consumption. 0 is perfectly equal, 100 is one person holding everything."}),
    ("SI.POV.DDAY", "Economy", "Extreme poverty", "%", 1, {"note": "Share of people living on less than $3.00 a day, in 2021 prices."}),
    ("SP.DYN.LE00.IN", "Health", "Life expectancy", " years", 1, {"note": "Years a newborn would live if death rates stayed as they were that year."}),
    ("SH.DYN.MORT", "Health", "Deaths before age 5", " per 1,000", 1, {"note": "Children dying before their fifth birthday, per 1,000 born."}),
    ("SH.XPD.CHEX.GD.ZS", "Health", "Health spending", "% of GDP", 1, {"note": "Public and private health spending as a share of GDP."}),
    ("SE.SEC.ENRR", "Education", "Secondary enrolment", "%", 1, {"note": "Pupils of any age in secondary school, compared with the number of children of that age. Can pass 100%."}),
    ("SE.ADT.LITR.ZS", "Education", "Adult literacy", "%", 1, {"note": "Share of people aged 15 and over who can read and write a short simple statement."}),
    ("SE.XPD.TOTL.GD.ZS", "Education", "Education spending", "% of GDP", 1, {"note": "Government spending on education as a share of GDP."}),
    ("SP.POP.TOTL", "People", "Population", "", 0, {"log": True, "note": "Everyone living in the country at mid-year."}),
    ("SP.RUR.TOTL.ZS", "People", "Rural population", "%", 1, {"note": "Share of people living in rural areas, as each country defines them."}),
    ("SP.DYN.TFRT.IN", "People", "Births per woman", "", 2, {"note": "Children a woman would have if birth rates stayed as they were that year."}),
    ("SP.POP.65UP.TO.ZS", "People", "Aged 65 and over", "%", 1, {"note": "Share of the population aged 65 or older."}),
    ("EN.GHG.CO2.PC.CE.AR5", "Environment", "CO\u2082 per person", " tonnes", 2, {"log": True, "note": "Carbon dioxide emitted per person, not counting land use and forests."}),
    ("EG.FEC.RNEW.ZS", "Environment", "Renewable energy", "%", 1, {"note": "Renewables as a share of all energy used, including wood and other biomass."}),
    ("EG.ELC.ACCS.ZS", "Technology", "Access to electricity", "%", 1, {"note": "Share of people with electricity at home."}),
    ("IT.NET.USER.ZS", "Technology", "Internet users", "%", 1, {"note": "Share of people who used the internet in the last three months."}),
]


# The World Bank list has no position for these.
POSITIONS = {"CHI": (49.4, -2.4), "CUW": (12.1, -68.9), "GIB": (36.1, -5.35),
             "MAF": (18.1, -63.05), "PSE": (31.9, 35.2), "SXM": (18.03, -63.06)}


def fetch(url, tries=4):
    for n in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                return json.load(r)
        except Exception as e:
            if n == tries - 1:
                sys.exit(f"Could not download {url}: {e}")
            time.sleep(5 * (n + 1))


def get(name, url, raw):
    return json.loads((raw / f"{name}.json").read_text("utf-8")) if raw else fetch(url)


def rounded(v, decimals):
    v = round(v, decimals)
    return int(v) if v == int(v) else v


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--raw", type=Path, help="folder of saved API answers")
    raw = ap.parse_args().raw

    # Countries only: the World Bank marks its regional totals "Aggregates".
    listing = get("country", API + "country?format=json&per_page=400", raw)[1]
    countries = {}
    for c in listing:
        if c["region"]["value"].strip() == "Aggregates":
            continue
        countries[c["id"]] = {
            "name": c["name"].strip(),
            "region": c["region"]["value"].strip(),
            "income": c["incomeLevel"]["value"].strip(),
        }
        if c["latitude"]:
            pos = float(c["latitude"]), float(c["longitude"])
        else:
            pos = POSITIONS.get(c["id"]) or sys.exit(f"No position for {c['id']}: add it to POSITIONS")
        countries[c["id"]].update(lat=pos[0], lon=pos[1])
    if len(countries) < 200:
        sys.exit(f"Only {len(countries)} countries in the list; expected over 200.")

    files, index, problems = {}, [], []
    for code, topic, name, unit, decimals, opts in FIELDS:
        url = f"{API}country/all/indicator/{code}?format=json&per_page=20000&date={FIRST}:{LAST}"
        meta, rows = get(code, url, raw)
        if meta["pages"] != 1:
            problems.append(f"{code}: answer was split over {meta['pages']} pages")
        values = {}
        for r in rows:
            iso, v = r["countryiso3code"], r["value"]
            if iso in countries and v is not None:
                values.setdefault(iso, [None] * len(YEARS))[int(r["date"]) - FIRST] = rounded(v, decimals)
        path = OUT / f"{code}.json"
        if path.exists():
            lost = set(json.loads(path.read_text("utf-8"))["values"]) - set(values)
            if len(lost) > MAX_LOST:
                problems.append(f"{code}: lost {len(lost)} countries, such as {sorted(lost)[:5]}")
        if len(values) < 100:
            problems.append(f"{code}: only {len(values)} countries have data")
        coverage = [sum(v[i] is not None for v in values.values()) for i in range(len(YEARS))]
        info = {"code": code, "topic": topic, "name": name, "unit": unit, "decimals": decimals,
                "official": rows[0]["indicator"]["value"], "updated": meta["lastupdated"],
                "coverage": coverage, **opts}
        index.append(info)
        files[path] = {**info, "source": "World Bank, World Development Indicators (CC BY 4.0)",
                       "first": FIRST, "values": dict(sorted(values.items()))}
        print(f"{code:22} {len(values):4} countries, best year {max(coverage)}")

    if problems:
        sys.exit("Nothing written.\n" + "\n".join(problems))
    OUT.mkdir(exist_ok=True)
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    for path, body in files.items():
        path.write_text(dump(body), "utf-8")
    (OUT / "fields.json").write_text(dump({"first": FIRST, "last": LAST, "fields": index}), "utf-8")
    (OUT / "countries.json").write_text(dump(countries), "utf-8")


if __name__ == "__main__":
    main()
