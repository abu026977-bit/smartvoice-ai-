from flask import Flask, render_template, request, jsonify, send_file
import edge_tts
import asyncio
import io
import requests
from xml.sax.saxutils import escape
from pydub import AudioSegment

app = Flask(__name__)

VOICE_CACHE = None
AZURE_VOICE_CACHE = {}  # keyed by region


async def _fetch_voices():
    return await edge_tts.list_voices()


def get_voices():
    """Cache the voice list in memory after the first request."""
    global VOICE_CACHE
    if VOICE_CACHE is None:
        VOICE_CACHE = asyncio.run(_fetch_voices())
    return VOICE_CACHE


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/voices")
def api_voices():
    voices = get_voices()
    result = []
    for v in voices:
        result.append({
            "name": v["ShortName"],           # e.g. en-US-JennyNeural
            "gender": v["Gender"],             # Male / Female
            "locale": v["Locale"],             # e.g. en-US
            "friendly": v.get("FriendlyName", v["ShortName"]),
        })
    result.sort(key=lambda x: (x["locale"], x["gender"]))
    return jsonify(result)


async def _synthesize(text, voice, rate, pitch):
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    audio_bytes = b""
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_bytes += chunk["data"]
    return audio_bytes


def _bump_pitch(pitch_str, extra_hz):
    """Add extra Hz on top of the user's chosen pitch, for child-voice simulation."""
    try:
        base = int(pitch_str.replace("Hz", "").replace("+", ""))
    except (ValueError, AttributeError):
        base = 0
    total = base + extra_hz
    sign = "+" if total >= 0 else ""
    return f"{sign}{total}Hz"


@app.route("/api/generate", methods=["POST"])
def api_generate():
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()
    voice = data.get("voice")
    rate = data.get("rate", "+0%")
    pitch = data.get("pitch", "+0Hz")
    fmt = data.get("format", "mp3")
    child_mode = bool(data.get("child_mode"))

    if not text:
        return jsonify({"error": "Please enter some text."}), 400
    if not voice:
        return jsonify({"error": "Please select a voice."}), 400
    if len(text) > 5000:
        return jsonify({"error": "Text must be under 5000 characters."}), 400

    if child_mode:
        pitch = _bump_pitch(pitch, 60)

    try:
        mp3_bytes = asyncio.run(_synthesize(text, voice, rate, pitch))
    except Exception as exc:
        return jsonify({"error": f"Voice generation failed: {exc}"}), 500

    if not mp3_bytes:
        return jsonify({"error": "No audio was generated. Try a different voice."}), 500

    if fmt == "wav":
        audio = AudioSegment.from_file(io.BytesIO(mp3_bytes), format="mp3")
        out = io.BytesIO()
        audio.export(out, format="wav")
        out.seek(0)
        return send_file(out, mimetype="audio/wav", download_name="smartvoice.wav")

    out = io.BytesIO(mp3_bytes)
    out.seek(0)
    return send_file(out, mimetype="audio/mpeg", download_name="smartvoice.mp3")


# ---------------------------------------------------------------------------
# Azure Speech (optional, free-tier) — adds emotion styles: cheerful, angry,
# sad, excited, whispering, etc. Requires the user's own free Azure Speech
# key + region (Azure's free F0 tier gives ~500k characters/month, no
# credit card required).
# ---------------------------------------------------------------------------

AZURE_STYLES = ["cheerful", "angry", "sad", "excited", "friendly", "whispering", "terrified", "shouting"]


def _azure_token(key, region):
    url = f"https://{region}.api.cognitive.microsoft.com/sts/v1.0/issueToken"
    resp = requests.post(url, headers={"Ocp-Apim-Subscription-Key": key}, timeout=15)
    resp.raise_for_status()
    return resp.text


@app.route("/api/azure-voices", methods=["POST"])
def api_azure_voices():
    data = request.get_json(force=True, silent=True) or {}
    key = data.get("key")
    region = data.get("region")
    if not key or not region:
        return jsonify({"error": "Azure key and region are required."}), 400

    cache_key = f"{region}:{key[:6]}"
    if cache_key in AZURE_VOICE_CACHE:
        return jsonify(AZURE_VOICE_CACHE[cache_key])

    try:
        token = _azure_token(key, region)
        url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list"
        resp = requests.get(url, headers={"Authorization": f"Bearer {token}"}, timeout=15)
        resp.raise_for_status()
        voices = resp.json()
    except requests.exceptions.RequestException as exc:
        return jsonify({"error": f"Could not reach Azure: {exc}"}), 502

    result = []
    for v in voices:
        styles = v.get("StyleList", [])
        result.append({
            "name": v["ShortName"],
            "gender": v["Gender"],
            "locale": v["Locale"],
            "friendly": v.get("LocalName", v["ShortName"]),
            "styles": [s for s in styles if s in AZURE_STYLES] or ["neutral"],
        })
    result.sort(key=lambda x: (x["locale"], x["gender"]))
    AZURE_VOICE_CACHE[cache_key] = result
    return jsonify(result)


@app.route("/api/generate-azure", methods=["POST"])
def api_generate_azure():
    data = request.get_json(force=True, silent=True) or {}
    key = data.get("key")
    region = data.get("region")
    text = (data.get("text") or "").strip()
    voice = data.get("voice")
    style = data.get("style", "neutral")
    style_degree = data.get("style_degree", 1.5)
    locale = data.get("locale", "en-US")
    fmt = data.get("format", "mp3")
    child_mode = bool(data.get("child_mode"))

    if not key or not region:
        return jsonify({"error": "Azure key and region are required."}), 400
    if not text:
        return jsonify({"error": "Please enter some text."}), 400
    if not voice:
        return jsonify({"error": "Please select a voice."}), 400
    if len(text) > 5000:
        return jsonify({"error": "Text must be under 5000 characters."}), 400

    safe_text = escape(text)
    prosody_open, prosody_close = "", ""
    if child_mode:
        prosody_open = "<prosody pitch='+40%' rate='+8%'>"
        prosody_close = "</prosody>"

    if style and style != "neutral":
        voice_body = (
            f"<mstts:express-as style='{style}' styledegree='{style_degree}'>"
            f"{prosody_open}{safe_text}{prosody_close}"
            f"</mstts:express-as>"
        )
    else:
        voice_body = f"{prosody_open}{safe_text}{prosody_close}"

    ssml = (
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' "
        "xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='{locale}'>"
        "<voice name='{voice}'>{body}</voice></speak>"
    ).format(locale=locale, voice=voice, body=voice_body)

    output_format = (
        "riff-24khz-16bit-mono-pcm" if fmt == "wav" else "audio-24khz-48kbitrate-mono-mp3"
    )

    try:
        token = _azure_token(key, region)
        url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
        resp = requests.post(
            url,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": output_format,
            },
            data=ssml.encode("utf-8"),
            timeout=30,
        )
        resp.raise_for_status()
    except requests.exceptions.RequestException as exc:
        detail = ""
        if getattr(exc, "response", None) is not None:
            detail = exc.response.text[:200]
        return jsonify({"error": f"Azure request failed: {exc} {detail}"}), 502

    out = io.BytesIO(resp.content)
    out.seek(0)
    mimetype = "audio/wav" if fmt == "wav" else "audio/mpeg"
    name = "smartvoice.wav" if fmt == "wav" else "smartvoice.mp3"
    return send_file(out, mimetype=mimetype, download_name=name)


@app.route("/healthz")
def healthz():
    return {"status": "ok"}


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
