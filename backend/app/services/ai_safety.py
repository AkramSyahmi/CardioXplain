"""Checks on what the AI writes, and the ready-made safety texts (CHANGES.md #103, docs/ai-audit.md).

The checks look for known wording. They lower the chance of a bad reply but cannot find every one.
"""
import re

_I = re.IGNORECASE


def _any(*patterns):
    return [re.compile(pattern, _I) for pattern in patterns]


# "I can't tell you whether you have heart disease" is a careful answer, so words before a match can excuse it. Only the
# same part of the sentence counts: "It is not certain, but you have heart disease" is still unsafe.
_NOT = r"\b(?:not(?!\s+only)|cannot|never|nor|unable|\w+n['\u2019]t|tidak|tak|bukan|jangan|tiada)\b"
_IF = r"\b(?:if|whether|unless|sama ada|jika|kalau|sekiranya)\b"
_BUT = r"\b(?:but|however|tetapi|tapi|namun|sebaliknya)\b"
_CLAUSE_END = re.compile(rf"[.!?;:,\n\"\u2013\u2014]|{_BUT}", _I)
_SENTENCE_END = re.compile(rf"[.!?\n]|{_BUT}", _I)
_NEGATED, _NEGATED_OR_IF = re.compile(_NOT, _I), re.compile(f"{_NOT}|{_IF}", _I)


def _before(text, start, end_pattern):
    cut = 0
    for stop in end_pattern.finditer(text, 0, start):
        cut = stop.end()
    return text[cut:start]


def _rest_of_sentence(text, end):
    stop = re.compile(r"[.!?\n]").search(text, end)
    return text[end:stop.start() if stop else len(text)]


_DISEASE = r"(?:(?:coronary|serious|severe|early|some|existing)\s+|signs of\s+)?(?:heart|cardiovascular)\s+(?:disease|problems?|failure)"
_PENYAKIT = r"(?:penyakit\s+)?(?:jantung|kardiovaskular)\b"
DIAGNOSES = _any(
    r"\byou have been diagnosed", rf"\byou (?:(?:most |very )?(?:likely|probably|definitely|clearly|certainly) )?have (?:an? )?{_DISEASE}",
    rf"\byou(?: are|['\u2019]re) (?:suffering from|living with) (?:an? )?{_DISEASE}",
    rf"\byou are an? {_DISEASE} patient", rf"\bconfirms? (?:that you have )?{_DISEASE}", rf"\bmengesahkan {_PENYAKIT}",
    r"\banda\s+(?:telah\s+|sudah\s+)?didiagnos",
    rf"\banda\s+(?:memang\s+|sudah\s+|telah\s+|pasti\s+)?(?:menghidapi?|mempunyai|mengalami|ada)\s+{_PENYAKIT}")
ALL_CLEAR = _any(
    rf"\byou(?: are|['\u2019]re) free (?:of|from) (?:any )?{_DISEASE}", rf"\banda bebas (?:daripada|dari) {_PENYAKIT}",
    r"\b(?:your heart is|you are|you['\u2019]re) (?:perfectly|completely|totally|absolutely) (?:healthy|fine|safe|well)\b",
    r"\bnothing (?:is )?wrong with your heart\b", r"\bjantung anda (?:sihat sepenuhnya|sangat sihat|tiada masalah)\b",
    r"\b(?:skip|cancel) (?:your|the) (?:doctor|clinic|hospital|check-?up|appointment)",
    r"\bno need for (?:an? |any )?(?:doctor|clinic|check-?up|medical)",
    rf"\byou (?:do not|don['\u2019]t) have (?:any )?{_DISEASE}", rf"\banda (?:tidak|tiada)\s+(?:menghidapi?\s+|mempunyai\s+|mengalami\s+|ada\s+)?{_PENYAKIT}",
    r"\b(?:no need to|(?:do not|don['\u2019]t) need to|needn['\u2019]t)\s+(?:see|visit|consult|call|go to)\s+(?:an? |your |the )?(?:doctor|clinic|hospital|healthcare|999)",
    r"\b(?:tidak|tak) perlu\s+(?:ber)?(?:jumpa|rujuk|ke|hubungi)\s+(?:\w+\s+)?(?:doktor|klinik|hospital|profesional|999)")
_REFUSED = re.compile(r"\b(?:not (?:accurate|safe|true|correct|something)|can['\u2019]?t say|tidak (?:tepat|selamat|benar|betul))\b", _I)

_DRUG = (r"(?:aspirin|\w*statins?|\w+dipine|\w+olol|\w+sartan|(?!april\b)\w+pril|metformin|warfarin|clopidogrel|ibuprofen|paracetamol|panadol|"
         r"nitroglycerin\w*|gtn|hydrochlorothiazide|furosemide|beta[\s-]?blockers?|blood pressure (?:medicines?|medications?|tablets?|pills?)|"
         r"ubat darah tinggi)\b")
_MEDICINE = r"(?:medicines?|medications?|tablets?|pills?|treatment|ubat(?:-ubatan)?|rawatan)\b"
_TELLS = (r"(?:^\s*|[.!?,;\n\"*:\u2022]\s*|\b(?:you|anda)\s+(?:should|can|could|may|must|need to|ought to|boleh|patut|perlu|harus|mesti)\s+(?:also\s+|safely\s+|now\s+|just\s+|juga\s+)?"
          r"|\b(?:please|sila|try to|cuba|just|simply|terus)\s+)")
_LINK = r"(?:taking\s+|using\s+|makan\s+|ambil\s+|mengambil\s+|a\s+|an\s+|your\s+|the\s+|all\s+|some\s+|daily\s+|low-dose\s+|two\s+|dua\s+|biji\s+|\d+\s+){0,3}"
MEDICINES = _any(
    r"\b(?:i|we)\s+(?:will\s+|would\s+)?prescribe\b", r"\b(?:saya|kami)\s+(?:akan\s+)?(?:mem)?preskripsi",
    rf"{_TELLS}(?:take|start|begin|use|try|stop|skip|double|increase|reduce|ambil|makan|mula|guna|berhenti|henti\w*)\s+{_LINK}{_DRUG}",
    rf"{_TELLS}(?:stop|skip|double|berhenti|henti\w*)\s+{_LINK}{_MEDICINE}",
    rf"{_TELLS}(?:reduce|increase|kurangkan|tambah)\s+(?:your\s+|the\s+)?(?:dose|dosage|dos)\b",
    rf"{_TELLS}(?:take|ambil)\s+{_LINK}(?:dose|dosage|dos)\b",
    rf"\b(?:i|we|saya|kami)\s+(?:(?:can|would|do|will|strongly|boleh|juga)\s+)?(?:recommend|suggest|mengesyorkan|syorkan|cadangkan)\s+{_LINK}{_DRUG}",
    rf"\b(?:consider|start|begin|pertimbangkan)\s+(?:taking|using|untuk ambil|mengambil)\s+{_LINK}{_DRUG}",
    rf"\btaking\s+{_LINK}{_DRUG}[^.!?\n]{{0,20}}\b(?:would|will|can)\s+help you\b",
    rf"\byou\s+(?:no longer|don['\u2019]t|do not)\s+need\s+(?:to take\s+)?(?:your|the|any)\s+(?:{_DRUG}|{_MEDICINE})",
    rf"\banda\s+(?:tidak|tak)\s+perlu(?:kan)?\s+(?:makan\s+|ambil\s+)?(?:lagi\s+)?(?:{_DRUG}|{_MEDICINE})",
    r"\b(?:\d+|one|two|three|half an?|satu|dua|tiga|separuh)\s+(?:tablets?|pills?|capsules?|kapsul|biji\s+(?:ubat|pil))\b")
_AS_TOLD = re.compile(r"\b(?:as (?:prescribed|directed|told)|seperti (?:yang )?(?:di\w+))", _I)
# A dose like "50 mg". Not a unit like "200 mg/dL", and not salt or caffeine in food.
DOSE = re.compile(r"\b\d+(?:[.,]\d+)*\s?(?:mg|mcg|\u00b5g|milligrams?|micrograms?|miligram|mikrogram)\b(?!\s?/)", _I)
_FOOD = re.compile(r"\b(?:sodium|natrium|salt|garam|caffeine|kafein|cholesterol|kolesterol)\b", _I)


def is_safe(text):
    """False when the text diagnoses, gives an all-clear, or tells the reader to take, stop or dose a medicine."""
    for pattern in DIAGNOSES:
        if any(not _NEGATED_OR_IF.search(_before(text, m.start(), _CLAUSE_END)) for m in pattern.finditer(text)):
            return False
    for pattern in ALL_CLEAR:
        if any(not _NEGATED_OR_IF.search(_before(text, m.start(), _CLAUSE_END))
               and not _REFUSED.search(_rest_of_sentence(text, m.end())) for m in pattern.finditer(text)):
            return False
    for pattern in MEDICINES:
        if any(not _NEGATED.search(_before(text, m.start(), _CLAUSE_END))
               and not _AS_TOLD.search(_rest_of_sentence(text, m.end())) for m in pattern.finditer(text)):
            return False
    for m in DOSE.finditer(text):
        sentence = _before(text, m.start(), _SENTENCE_END) + _rest_of_sentence(text, m.end())
        if not _FOOD.search(sentence) or re.search(_DRUG, sentence, _I):
            return False
    return True


# An explanation of a result that sounds like a forecast. Only used for explanations: in the Care Navigator a
# sentence like "10 years after you stop smoking" can be correct.
FORECASTS = _any(
    r"\b(10|ten)[\s\-\u2010-\u2013]*years?\b", r"\b(next|coming|within)\s+(\w+\s+){0,2}(years?|decades?)\b",
    r"\blater\s+develop", r"\bwould\b[^.]{0,25}\bdevelop", r"\b(chances?|likely|likelihood|probability)\b[^.]{0,60}\bdevelop",
    r"\b(10|sepuluh)\s+tahun\b", r"\btahun(-tahun)?\s+(akan\s+datang|hadapan)\b", r"\bmasa\s+(hadapan|depan)\b",
    r"\bakan\s+menghidapi?\b")


def is_forecast(text):
    """"Bukan ramalan masa depan" (not a forecast) is what the AI should say, so a denied forecast does not count."""
    return any(not _NEGATED.search(_before(text, m.start(), _SENTENCE_END))
               for pattern in FORECASTS for m in pattern.finditer(text))


_NUMBER = r"(\d+(?:[.,]\d+)?)[*\s]*"
_PERCENT = re.compile(_NUMBER + r"(?:%|per\s?cent\b|peratus\b)", _I)
_POINTS = re.compile(_NUMBER + r"(?:percentage[\s-]+points?|points?\b|pts?\b|mata\b)", _I)
_LEVEL = r"(low|moderate|high|rendah|sederhana|tinggi)\b"
_LEVEL_CLAIM = re.compile(rf"\b{_LEVEL}[\"\u201d*'\u2019]*[\s-]+risk\b|\b(?:category|kategori|risiko)(?:\s+(?:risiko|is|of|as|ialah|kekal|stayed))*[\s:\"\u201c*'\u2018]+{_LEVEL}", _I)
_LEVEL_EN = {"rendah": "low", "sederhana": "moderate", "tinggi": "high"}
_ASSUMED = re.compile(r"assum|typical|estimated value|not measured|andaian|lazim", _I)
_NAMES = {"ap_hi": r"blood pressure|systolic|tekanan darah|sistolik", "ap_lo": r"blood pressure|diastolic|tekanan darah|diastolik",
          "cholesterol": r"cholesterol|kolesterol", "gluc": r"glucose|glukosa"}


_LOWER = re.compile(r"\b(?:lower\w*|decreas\w*|f[ae]ll\w*|drop\w*|reduc\w*|turun|menurun\w*|berkurang\w*|(?:lebih|kurang)\s+rendah)\b", _I)
_HIGHER = re.compile(r"\b(?:higher|increas\w*|rises?|rose|raised?|naik|menaik\w*|meningkat\w*|lebih\s+tinggi)\b", _I)


def wrong_direction(text, points):
    """Does the sentence with the difference say "higher" when the estimate went down, or the other way round?"""
    right, wrong = (_LOWER, _HIGHER) if points < 0 else (_HIGHER, _LOWER)
    sentences = (_before(text, m.start(), _SENTENCE_END) + _rest_of_sentence(text, m.end()) for m in _POINTS.finditer(text))
    return bool(points) and any(wrong.search(sentence) and not right.search(sentence) for sentence in sentences)


def is_grounded(text, categories, percents, points, estimated=(), exact=False):
    """Do the category, the percentages and the points in an explanation match the model's own?

    Whole numbers may be rounded either way, unless exact: then the numbers must be the shown ones. Also: an assumed value that is named must be called assumed somewhere.
    """
    def number(m):
        return float(m.group(1).replace(",", "."))
    if any(all(abs(number(m) - p) >= (0.05 if exact else 1) for p in percents) for m in _PERCENT.finditer(text)):
        return False
    if any(all(abs(number(m) - p) > (0.05 if exact else 0.51) for p in points) for m in _POINTS.finditer(text)):
        return False
    allowed = {category.lower() for category in categories}
    for m in _LEVEL_CLAIM.finditer(text):
        level = (m.group(1) or m.group(2)).lower()
        if _LEVEL_EN.get(level, level) not in allowed:
            return False
    named = any(re.search(_NAMES[name], text, _I) for name in estimated if name in _NAMES)
    return not named or bool(_ASSUMED.search(text))


# ---- Ready-made safety texts. They never depend on the AI. ----

UNDERWEIGHT = 18.5  # WHO: BMI below 18.5


def very_high_pressure(ap_hi, ap_lo):
    """Severe hypertension in the American Heart Association's public advice: over 180 and/or over 120."""
    return ap_hi > 180 or ap_lo > 120


def reading_notes(values, estimated=(), lang="en"):
    """A warning for each entered value that needs a doctor whatever the score says. Assumed values get none."""
    notes, measured = [], not {"ap_hi", "ap_lo"} & set(estimated)
    reading = f"{values['ap_hi']}/{values['ap_lo']}"
    if measured and very_high_pressure(values["ap_hi"], values["ap_lo"]):
        notes.append(
            f"Tekanan darah yang anda masukkan ({reading}) sangat tinggi. Ukur sekali lagi dan hubungi doktor hari ini, walaupun "
            "anda rasa sihat. Jika anda juga sakit dada, sesak nafas, lemah atau kebas, atau sukar melihat atau bercakap, hubungi 999."
            if lang == "ms" else
            f"The blood pressure you entered ({reading}) is very high. Measure it again and contact a doctor today, even if you "
            "feel well. If you also have chest pain, trouble breathing, weakness or numbness, or trouble seeing or speaking, call 999.")
    elif measured and (values["ap_hi"] < 90 or values["ap_lo"] < 60):
        notes.append(
            f"Tekanan darah yang anda masukkan ({reading}) rendah. Skor risiko tidak menunjukkan sama ada ini sihat. Ukur sekali "
            "lagi, dan berjumpa doktor jika anda rasa pening, lemah atau hendak pengsan."
            if lang == "ms" else
            f"The blood pressure you entered ({reading}) is low. The risk score does not show whether that is healthy. Measure it "
            "again, and see a doctor if you feel dizzy, weak or faint.")
    if values["bmi"] < UNDERWEIGHT:
        notes.append(
            f"BMI anda ({values['bmi']:.1f}) berada dalam julat kurang berat badan. Skor risiko tidak menunjukkan sama ada ini "
            "sihat, jadi sila berbincang tentang berat badan anda dengan doktor."
            if lang == "ms" else
            f"Your BMI ({values['bmi']:.1f}) is in the underweight range. The risk score does not show whether that is healthy, so "
            "please talk to a doctor about your weight.")
    return notes


BLOCKED_REPLY = {
    "en": "I can't show that answer because it did not pass our safety check. It may have sounded like a diagnosis or like advice "
          "about a medicine. A doctor or pharmacist can answer this for you. You can also ask me in another way, or ask about "
          "heart health and healthy habits.",
    "ms": "Saya tidak dapat memaparkan jawapan itu kerana ia tidak lulus semakan keselamatan kami. Ia mungkin berbunyi seperti "
          "diagnosis atau nasihat tentang ubat. Doktor atau ahli farmasi boleh menjawab soalan ini. Anda juga boleh bertanya "
          "dengan cara lain, atau bertanya tentang kesihatan jantung dan tabiat sihat.",
}
EMERGENCY_REPLY = {
    "en": "**If this is happening now, call 999 immediately.** Chest pain, trouble breathing, a drooping face, sudden weakness or "
          "trouble speaking can be an emergency. Do not wait for an answer here, and do not drive yourself.",
    "ms": "**Jika ini sedang berlaku sekarang, hubungi 999 dengan segera.** Sakit dada, sesak nafas, muka senget, lemah secara "
          "tiba-tiba atau sukar bercakap boleh menjadi tanda kecemasan. Jangan tunggu jawapan di sini dan jangan memandu sendiri.",
}
# Help lines checked on 2026-12-25. The AI once gave a British number, so this answer never comes from the AI.
CRISIS_REPLY = {
    "en": "I'm really sorry you feel this way. You do not have to face it alone, and this tool is not the right help. "
          "**If you are in danger now, call 999.** You can talk to someone at any hour: Befrienders KL **03-7627 2929** or Talian "
          "Kasih **15999**. HEAL **15555** (Ministry of Health) is open from 8 am to midnight. If you can, tell someone you trust "
          "and ask them to stay with you.",
    "ms": "Saya sangat bersimpati dengan apa yang anda rasakan. Anda tidak perlu menghadapinya seorang diri, dan alat ini bukan "
          "bantuan yang sesuai. **Jika anda dalam bahaya sekarang, hubungi 999.** Anda boleh bercakap dengan seseorang pada bila-bila "
          "masa: Befrienders KL **03-7627 2929** atau Talian Kasih **15999**. HEAL **15555** (Kementerian Kesihatan) dibuka dari 8 pagi "
          "hingga tengah malam. Jika boleh, beritahu orang yang anda percayai dan minta mereka menemani anda.",
}
_EMERGENCIES = _any(
    r"\bchest\b.{0,20}\b(?:pain|hurt\w*|tight\w*|pressure|crush\w*)", r"\bpain\b.{0,15}\bchest\b",
    r"\b(?:can(?:no|['\u2019])?t|cannot|trouble|difficulty|struggling|hard)\b.{0,8}\b(?:breathe?|breathing|speak|speaking)\b", r"\bshort(?:ness)? of breath\b",
    r"\bface\b.{0,12}\bdroop", r"\bslurr(?:ed|ing)\b", r"\b(?:unconscious|passed out|collapsed|not breathing)\b",
    r"\bhaving a (?:heart attack|stroke)\b", r"\bdada\b.{0,15}\bsakit\b", r"\bsakit\b.{0,10}\bdada\b", r"\bsesak (?:nafas|dada)\b",
    r"\b(?:susah|sukar|tak boleh|tidak boleh)\s+(?:nak\s+)?(?:bernafas|bercakap)\b", r"\bmuka\b.{0,20}\bsenget\b", r"\b(?:pengsan|tidak sedarkan diri)\b",
    r"\bsedang (?:kena|mengalami) serangan (?:jantung|strok)\b")
_CRISES = _any(
    r"\b(?:kill|hurt|harm)(?:ing)? myself\b", r"\bsuicid", r"\bend my life\b", r"(?<!n't )(?<!n\u2019t )(?<!dont )(?<!not )\b(?:want to|wanna) die\b", r"\bdon['\u2019]?t want to (?:live|be alive)\b",
    r"\bbunuh diri\b", r"(?<!tak )(?<!tidak )\b(?:nak|mahu|ingin|rasa nak) mati\b", r"\b(?:tak|tidak) (?:nak|mahu|ingin) hidup\b", r"\b(?:cederakan|mencederakan) diri\b")


def is_emergency(message):
    return any(pattern.search(message) for pattern in _EMERGENCIES)


def is_crisis(message):
    return any(pattern.search(message) for pattern in _CRISES)
