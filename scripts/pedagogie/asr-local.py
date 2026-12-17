#!/usr/bin/env python3
"""asr-local.py : piste de reference d'UN rendu video local (phase 02, REGLES §8 ter, cellule Transcripts et
sous-titres, amendee par D26). contrat : REGLES §8 ter, cellule Transcripts et sous-titres.

Reglages mesures le 2026-09-24 (faster-whisper 1.2.1) : large-v3, cuda float16, lots de 16, beam 5, detecteur de
voix explicite, horodatage au mot, AUCUN conditionnement sur le texte precedent (il propage boucles et derive des
temps), vocabulaire amorce par un fichier de termes (Ichor, TradingView, EMA...).

Le redecoupage en repliques de phrase (fonction resegment) vient d'un dossier donne par --resegment-dir ou par la
variable ASR_RESEGMENT_DIR : le seul fichier *.py de ce dossier qui definit `def resegment(` est charge tel quel.
Le modele vient du cache local donne par --models-dir ou ASR_MODELS_DIR, charge sans aucun reseau
(local_files_only, HF_HUB_OFFLINE=1 pose pour ce seul processus). Aucun chemin de poste dans ce fichier : un
dossier absent est un refus nomme (code 2), jamais un repli silencieux.

Usage : <venv>/python.exe asr-local.py --in <rendu.mp4> --id <idVimeo> --out-dir <dossier>
            --resegment-dir <dossier> --models-dir <dossier> --termes <fichier> [--vtt]
        asr-local.py --contrat
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import importlib.util
import json
import os
import re
import sys
import time
from pathlib import Path

MODELE_EPINGLE = "large-v3"

CONTRAT = """asr-local.py
  entree  : un rendu video ou audio local, jamais une adresse
  requis  : --in <fichier> --id <idVimeo> --out-dir <dossier>
            --termes <fichier> : amorce du vocabulaire, son sha256 est toujours ecrit (revue V1-m3 : asr.schema.json l'exige)
            --resegment-dir <dossier> (ou ASR_RESEGMENT_DIR) : un seul *.py y definit `def resegment(`
            --models-dir <dossier> (ou ASR_MODELS_DIR) : cache local du modele, lu sans reseau (local_files_only)
  options : --vtt (ecrit aussi <id>.asr.vtt) ; --model n'admet que large-v3 (asr.schema.json l'epingle)
  sortie  : <id>.asr.json {id, produitPar, modele, snapshot, resegment, sha256Entree, sha256Termes, device, computeType, parametres,
            langueDetectee, dureeMs, cues[{i, debutMs, finMs, texte}], mots[{w, debutMs, finMs, p}]}
            snapshot = nom du dossier snapshots/<sha> resolu dans le cache ; resegment = true (jamais de repli)
            <id>.asr.run.json {horodatage, chargementModeleMs, transcriptionMs, segmentsBruts, resegmentStats,
            resegmentSource, aideCuda, snapshot, sha256Entree, sha256Termes, sha256Sortie} ; chaque fichier ecrit en temporaire puis renomme
            rien d'autre (ni .vtt sans --vtt, ni .txt)
  ligne   : <id> repliques=<n> mots=<n> dureeMs=<n>
  codes   : 0 au moins une replique ;
            2 FAIL-AVEUGLE <motif> sur stderr : argument manquant (--termes compris), fichier --termes introuvable,
            --resegment-dir ou --models-dir absent ou introuvable,
            resegment introuvable ou ambigu, modele autre que large-v3, modele absent du cache local, entree
            illisible, transcription vide ; une erreur d'arguments (manquant, inconnu, mal forme) aussi"""


def refus(motif: str) -> int:
    print(f"FAIL-AVEUGLE {motif}", file=sys.stderr)
    return 2


class ArgumentsRefuses(argparse.ArgumentParser):
    """Une erreur d'arguments est un refus nomme, jamais le seul message d'argparse : le contrat le promettait et
    `pipeline.mjs --verifier --python` le juge sur la ligne FAIL-AVEUGLE (revue R1-m4, mesure du 2026-09-25 :
    argparse sortait en 2 sans elle, TEMOINS 12/13)."""

    def error(self, message: str) -> None:  # type: ignore[override]
        print(f"FAIL-AVEUGLE arguments : {message}", file=sys.stderr)
        sys.exit(2)


def ecrire_atomique(p: Path, texte: str) -> None:
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(texte, encoding="utf-8")
    os.replace(tmp, p)


def sha256_fichier(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def vtt_ts(ms: int) -> str:
    h, r = divmod(ms, 3600000)
    m, r = divmod(r, 60000)
    s, milli = divmod(r, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{milli:03d}"


def dossier_requis(valeur: str | None, variable: str, drapeau: str) -> tuple[Path | None, str | None]:
    v = valeur or os.environ.get(variable)
    if not v:
        return None, f"{drapeau} absent (ni argument ni variable {variable})"
    d = Path(v)
    if not d.is_dir():
        return None, f"{drapeau} introuvable : {d.name}"
    return d, None


def source_resegment(d: Path) -> tuple[Path | None, str | None]:
    candidats = [f for f in sorted(d.glob("*.py"))
                 if re.search(r"^def resegment\(", f.read_text(encoding="utf-8", errors="replace"), re.M)]
    if len(candidats) != 1:
        return None, f"resegment {'introuvable' if not candidats else 'ambigu'} dans --resegment-dir ({len(candidats)} fichiers le definissent)"
    return candidats[0], None


def main() -> int:
    if "--contrat" in sys.argv:
        print(CONTRAT)
        return 0
    p = ArgumentsRefuses(description="piste de reference ASR d'un rendu local ; --contrat pour le contrat exact")
    p.add_argument("--in", dest="src", required=True)
    p.add_argument("--id", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--resegment-dir", default=None, help="dossier du redecoupage (sinon ASR_RESEGMENT_DIR)")
    p.add_argument("--models-dir", default=None, help="cache local du modele (sinon ASR_MODELS_DIR)")
    # --termes est requis ; sans lui, sha256Termes vaudrait null, hors asr.schema.json.
    p.add_argument("--termes", required=True, help="fichier texte, un terme par ligne, amorce du vocabulaire")
    p.add_argument("--vtt", action="store_true", help="ecrit aussi <id>.asr.vtt")
    p.add_argument("--language", default="fr")
    p.add_argument("--model", default=MODELE_EPINGLE)
    p.add_argument("--device", default="cuda")
    p.add_argument("--compute-type", default="float16")
    p.add_argument("--batch-size", type=int, default=16)
    p.add_argument("--beam-size", type=int, default=5)
    a = p.parse_args()
    if not Path(a.termes).is_file():
        return refus(f"fichier --termes introuvable : {a.termes}")
    reseg_dir, faute = dossier_requis(a.resegment_dir, "ASR_RESEGMENT_DIR", "--resegment-dir")
    if faute:
        return refus(faute)
    models_dir, faute = dossier_requis(a.models_dir, "ASR_MODELS_DIR", "--models-dir")
    if faute:
        return refus(faute)
    if a.model != MODELE_EPINGLE:
        return refus(f"modele {a.model} refuse : seul {MODELE_EPINGLE} (asr.schema.json l'epingle)")
    fichier_reseg, faute = source_resegment(reseg_dir)
    if faute:
        return refus(faute)
    src = Path(a.src)
    if not src.is_file() or src.stat().st_size == 0:
        return refus(f"entree illisible : {src.name}")
    sha_entree = sha256_fichier(src)

    # Aucun reseau : pose pour ce seul processus, AVANT tout import de huggingface_hub (lu a l'import).
    os.environ["HF_HUB_OFFLINE"] = "1"
    sys.path.insert(0, str(reseg_dir))
    aide_cuda = (reseg_dir / "cuda_paths.py").is_file()
    if aide_cuda:
        import cuda_paths  # noqa: E402  (rend visibles les DLL CUDA installees par pip)

        cuda_paths.enable()
    # Charge onnxruntime (detecteur de voix Silero) AVANT tout fil de travail : importe a la volee pendant
    # que le pipeline par lots extrait deja les traits de l'audio, il faisait tomber le processus
    # (Windows fatal exception 0xc000070a, mesure sous faulthandler).
    import onnxruntime  # noqa: F401,E402

    spec = importlib.util.spec_from_file_location("asr_resegment_source", fichier_reseg)
    module = importlib.util.module_from_spec(spec)
    # Enregistre AVANT l'execution : un @dataclass du module relit sys.modules[__module__] (sans cela : AttributeError,
    # mesure sur la vraie source du redecoupage).
    sys.modules[spec.name] = module
    try:
        spec.loader.exec_module(module)
        resegment = getattr(module, "resegment")
    except Exception as e:  # pragma: no cover
        return refus(f"resegment non chargeable ({type(e).__name__}) : aucun repli sur les segments bruts")
    termes = []
    sha_termes = None
    if a.termes:
        termes = [t.strip() for t in Path(a.termes).read_text(encoding="utf-8").splitlines() if t.strip()]
        # Le vocabulaire amorce la reference ; son empreinte la suit, un fichier change se voit.
        sha_termes = sha256_fichier(Path(a.termes))
    amorce = ("Vocabulaire : " + ", ".join(termes) + ".") if termes else None
    t0 = time.time()
    from faster_whisper import BatchedInferencePipeline, WhisperModel
    from faster_whisper.utils import download_model

    try:
        chemin_modele = Path(download_model(a.model, local_files_only=True, cache_dir=str(models_dir)))
    except Exception as e:
        return refus(f"modele {a.model} absent du cache local ({type(e).__name__}) : aucun telechargement")
    snapshot = chemin_modele.name if chemin_modele.parent.name == "snapshots" else None
    if not snapshot:
        return refus(f"modele {a.model} hors d'un dossier snapshots/<sha> : {chemin_modele.name}")
    model = WhisperModel(str(chemin_modele), device=a.device, compute_type=a.compute_type, local_files_only=True)
    engine = BatchedInferencePipeline(model=model) if a.batch_size > 1 else model
    t1 = time.time()
    kw = {"beam_size": a.beam_size, "vad_filter": True, "word_timestamps": True, "language": a.language,
          "condition_on_previous_text": False}
    if amorce:
        kw["initial_prompt"] = amorce
    if a.batch_size > 1:
        kw["batch_size"] = a.batch_size
    segments_iter, info = engine.transcribe(str(src), **kw)
    segments = list(segments_iter)
    t2 = time.time()
    stats: dict = {}
    brutes = resegment(segments, stats)
    cues = [{"i": i, "debutMs": int(round(c["start"] * 1000)), "finMs": int(round(c["end"] * 1000)), "texte": c["text"].strip()}
            for i, c in enumerate(brutes) if c["text"].strip()]
    if not cues:
        return refus("transcription vide : aucune replique")
    mots = []
    for s in segments:
        for w in (getattr(s, "words", None) or []):
            mots.append({"w": w.word, "debutMs": int(round(w.start * 1000)), "finMs": int(round(w.end * 1000)),
                         "p": round(float(getattr(w, "probability", 0.0)), 3)})
    parametres = {k: v for k, v in kw.items() if k != "initial_prompt"}
    parametres["amorce"] = amorce
    doc = {
        "id": a.id,
        "produitPar": f"asr-local.py --in {src.name} --id {a.id}",
        "modele": a.model, "snapshot": snapshot, "resegment": True, "sha256Entree": sha_entree,
        "sha256Termes": sha_termes,
        "device": a.device, "computeType": a.compute_type, "parametres": parametres,
        "langueDetectee": getattr(info, "language", None),
        "dureeMs": int(round((getattr(info, "duration", 0) or 0) * 1000)),
        "cues": cues, "mots": mots,
    }
    out = Path(a.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    cible = out / f"{a.id}.asr.json"
    # Ecriture atomique : un processus coupe laisse l'ancien fichier ou aucun, jamais un demi-fichier.
    ecrire_atomique(cible, json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")
    if a.vtt:
        vtt = ["WEBVTT", ""]
        for c in cues:
            vtt += [str(c["i"] + 1), f"{vtt_ts(c['debutMs'])} --> {vtt_ts(c['finMs'])}", c["texte"], ""]
        ecrire_atomique(out / f"{a.id}.asr.vtt", "\n".join(vtt))
    run = {
        "horodatage": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "chargementModeleMs": int((t1 - t0) * 1000), "transcriptionMs": int((t2 - t1) * 1000),
        "segmentsBruts": len(segments), "resegmentStats": stats, "resegmentSource": fichier_reseg.name,
        "aideCuda": aide_cuda, "snapshot": snapshot,
        "sha256Entree": sha_entree, "sha256Termes": sha_termes, "sha256Sortie": sha256_fichier(cible),
    }
    ecrire_atomique(out / f"{a.id}.asr.run.json", json.dumps(run, ensure_ascii=False, indent=1) + "\n")
    print(f"{a.id} repliques={len(cues)} mots={len(mots)} dureeMs={doc['dureeMs']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
