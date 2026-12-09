import re
from statistics import mean, pstdev

WORD_RE = re.compile(r"[A-Za-z][A-Za-z'’-]*")
SENT_RE = re.compile(r"(?<=[.!?])[\"'”’)\]]*\s+(?=[A-Z0-9\"'“(])")

AI_PHRASES = [
    "delve", "delves", "delving", "tapestry", "testament to", "in today's", "fast-paced",
    "it is important to note", "it's important to note", "it is worth noting", "it's worth noting",
    "plays a crucial role", "plays a pivotal role", "plays a vital role", "a myriad of", "myriad",
    "navigate the complexities", "navigating the", "in the realm of", "ever-evolving", "landscape",
    "underscores", "underscore", "foster", "fostering", "harness", "harnessing", "leverage",
    "leveraging", "seamless", "seamlessly", "robust", "holistic", "multifaceted", "nuanced",
    "embark", "unlock", "unlocking", "elevate", "game-changer", "cutting-edge", "paramount",
    "pivotal", "intricate", "intricacies", "vibrant", "showcasing", "showcases", "dive into",
    "let's dive", "a rich", "rich tapestry", "serves as", "stands as", "not only", "realm",
    "crucial", "comprehensive", "transformative", "empower", "empowering", "streamline",
    "meticulous", "meticulously", "bustling", "enhance", "enhancing", "furthermore", "moreover",
    "in conclusion", "in summary", "ultimately", "notably", "additionally",
]

CONTRACTION_RE = re.compile(
    r"\b(?:[A-Za-z]+n['’]t|[A-Za-z]+['’](?:re|ve|ll|d|m)|(?:it|that|there|here|he|she|what|who|let|where)['’]s)\b", re.I
)

TRANSITIONS = [
    "additionally", "moreover", "furthermore", "in conclusion", "overall", "ultimately",
    "consequently", "notably", "importantly", "in summary", "as a result", "on the other hand",
    "in addition", "however", "therefore", "thus",
]


def clean(text):
    text = (text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text)


def paragraphs(text):
    parts = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    if len(parts) == 1:
        parts = [p.strip() for p in text.split("\n") if p.strip()]
    return parts


def sentences(text):
    flat = re.sub(r"\s+", " ", text).strip()
    return [s for s in SENT_RE.split(flat) if WORD_RE.search(s)]


def words(text):
    return [w.lower() for w in WORD_RE.findall(text)]


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def cv(values):
    if len(values) < 2:
        return 0.0
    m = mean(values)
    return pstdev(values) / m if m else 0.0


def mattr(tokens, window=50):
    if not tokens:
        return 0.0
    if len(tokens) < window:
        return len(set(tokens)) / len(tokens)
    return mean(len(set(tokens[i:i + window])) / window for i in range(len(tokens) - window + 1))


def phrase_hits(text):
    low = text.lower().replace("’", "'")
    hits = {}
    for p in AI_PHRASES:
        n = len(re.findall(r"\b" + re.escape(p) + r"\b", low))
        if n:
            hits[p] = n
    return hits


def transition_hits(text):
    hits = {}
    for s in sentences(text):
        start = s.lower().lstrip("\"'“(")
        for t in TRANSITIONS:
            if start.startswith(t + ",") or start.startswith(t + " "):
                hits[t] = hits.get(t, 0) + 1
    return hits


def fingerprint(text):
    ws = words(text)
    sents = sentences(text)
    lens = [len(words(s)) for s in sents]
    paras = paragraphs(text)
    per_k = 1000 / max(len(ws), 1)
    contractions = len(CONTRACTION_RE.findall(text))
    first_person = sum(1 for w in ws if w in {"i", "me", "my", "mine", "myself", "we", "our", "us"})
    return {
        "words": len(ws),
        "sentences": len(sents),
        "paragraphs": len(paras),
        "avg_sentence_len": round(mean(lens), 2) if lens else 0,
        "sentence_len_cv": round(cv(lens), 3),
        "paragraph_len_cv": round(cv([len(words(p)) for p in paras]), 3),
        "lexical_diversity": round(mattr(ws), 3),
        "avg_word_len": round(mean(len(w) for w in ws), 2) if ws else 0,
        "contractions_per_k": round(contractions * per_k, 2),
        "first_person_per_k": round(first_person * per_k, 2),
        "ai_phrases_per_k": round(sum(phrase_hits(text).values()) * per_k, 2),
        "transitions_per_k": round(sum(transition_hits(text).values()) * per_k, 2),
        "em_dash_per_k": round(text.count("—") * per_k, 2),
        "comma_per_sentence": round(text.count(",") / max(len(sents), 1), 2),
        "question_exclaim_per_k": round((text.count("?") + text.count("!")) * per_k, 2),
        "parentheses_per_k": round(text.count("(") * per_k, 2),
    }


WEIGHTS = {
    "uniform_sentences": 0.26,
    "ai_vocabulary": 0.24,
    "stock_transitions": 0.14,
    "few_contractions": 0.10,
    "flat_punctuation": 0.10,
    "impersonal_voice": 0.08,
    "em_dashes": 0.08,
}


def ai_likeness(fp):
    parts = {
        "uniform_sentences": clamp((0.62 - fp["sentence_len_cv"]) / 0.32) if fp["sentences"] >= 3 else 0.5,
        "ai_vocabulary": clamp(fp["ai_phrases_per_k"] / 12),
        "stock_transitions": clamp(fp["transitions_per_k"] / 10),
        "few_contractions": clamp((6 - fp["contractions_per_k"]) / 6),
        "flat_punctuation": clamp((4 - fp["question_exclaim_per_k"] - fp["parentheses_per_k"]) / 4),
        "impersonal_voice": clamp((8 - fp["first_person_per_k"]) / 8),
        "em_dashes": clamp(fp["em_dash_per_k"] / 6),
    }
    score = sum(parts[k] * WEIGHTS[k] for k in parts)
    return round(score * 100), {k: round(v, 2) for k, v in parts.items()}


def segment_scores(text):
    out = []
    for i, p in enumerate(paragraphs(text)):
        fp = fingerprint(p)
        score, _ = ai_likeness(fp)
        if fp["words"] < 25:
            score = round(score * 0.6 + 50 * 0.4)
        out.append({"index": i, "text": p, "words": fp["words"], "score": score})
    return out
