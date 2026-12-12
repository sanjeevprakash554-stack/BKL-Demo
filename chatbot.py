"""
BKL Association Flask Backend
- Persistent SQLite enquiry storage for all 7 financial products + General Contact
- Secure REST endpoints (/api/enquiries, /api/save-lead, /api/chat, /api/health)
- Protected Admin API preparation (/api/admin/login, /api/admin/enquiries, CSV export)
- Optional OpenAI REST enhancement (stdlib urllib) & optional SMTP notifications
"""

from collections import deque
from email.message import EmailMessage
from functools import wraps
import csv
from datetime import datetime, timezone
import io
import json
import os
import re
import secrets
import smtplib
import threading
import time
import urllib.error
import urllib.request

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, request
from flask_cors import CORS
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.middleware.proxy_fix import ProxyFix

import db

load_dotenv()

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
_raw_secret = (os.getenv("SECRET_KEY") or "").strip()
_has_configured_secret = bool(_raw_secret and "replace_with" not in _raw_secret.lower())
if os.getenv("FLASK_ENV", "").lower() == "production" and not _has_configured_secret:
    print("WARNING: SECRET_KEY is not configured for production; generating an ephemeral key.")
app.config["SECRET_KEY"] = _raw_secret if _has_configured_secret else secrets.token_hex(32)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # 64 KB request limit

# Restricted CORS Origins
_default_origins = (
    "http://localhost:5000,"
    "http://127.0.0.1:5000,"
    "http://localhost:3000,"
    "http://localhost:8000,"
    "http://127.0.0.1:8000"
)
_raw_origins = os.getenv("ALLOWED_ORIGINS", _default_origins)
ALLOWED_ORIGINS = [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()]

CORS(
    app,
    resources={r"/api/*": {"origins": ALLOWED_ORIGINS}, r"/health": {"origins": ALLOWED_ORIGINS}},
    supports_credentials=False,
)

# Product business limits (strictly matching confirmed business rules)
PRODUCT_LIMITS = {
    "Home Loan": (500000, 50000000),
    "Loan Against Property": (500000, 12500000),
    "Personal Loan": (500000, 2500000),
    "Home Loan Balance Transfer": (100000, None),
    "LAP Balance Transfer": (100000, None),
    "Commercial Property Purchase": (100000, None),
    "Commercial Mortgage": (100000, None),
    "General Contact": (None, None),
}

# Thread-safe in-memory IP rate limiter & chat session history
_RATE_LOCK = threading.Lock()
_RATE_BUCKETS = {}
_CHAT_LOCK = threading.Lock()
conversations = {}

SYSTEM_PROMPT = """You are an official financial advisory assistant for BKL Association in Tamil Nadu, India.

Supported Financial Products (7 Products):
1. Home Loan: ₹5 Lakhs – ₹5 Crores (salaried & self-employed; eligible no-ITR/GST and building-plan-not-required options subject to lender terms, never guaranteed).
2. Loan Against Property (LAP): ₹5 Lakhs – ₹1.25 Crores (residential & commercial properties; collateral & repayment risk applies).
3. Personal Loan: ₹5 Lakhs – ₹25 Lakhs (salaried employees, self-employed professionals, business owners).
4. Home Loan Balance Transfer: Refinancing an existing home loan; subject to lender eligibility; never guarantee interest savings.
5. LAP Balance Transfer: Refinancing an existing LAP; subject to property valuation and lender eligibility.
6. Commercial Property Purchase: NO fixed minimum or maximum loan amount; subject to property valuation and lender eligibility.
7. Commercial Mortgage: NO fixed minimum or maximum loan amount; subject to property valuation, lender policy and applicant eligibility.

Compliance Rules:
- Do NOT invent bank partnerships, fixed interest rates, processing fees, or guaranteed approvals.
- Direct contact: Phone 8072294235 | Email teambklassociation0003@gmail.com | Mon–Sat 9:30 AM – 6:30 PM IST.
- Respond in English or Tamil matching the user's language cleanly.
"""


def get_client_ip():
    forwarded = request.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr or "unknown"


def check_rate_limit(bucket_name, max_requests, window_seconds):
    ip = get_client_ip()
    key = f"{bucket_name}:{ip}"
    now = time.monotonic()
    with _RATE_LOCK:
        q = _RATE_BUCKETS.setdefault(key, deque())
        cutoff = now - window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= max_requests:
            return False
        q.append(now)
        return True


@app.after_request
def add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


def sanitize_text(value, max_len=250):
    if value is None:
        return ""
    s = str(value).strip()
    # Strip HTML tags and control characters safely
    s = re.sub(r"<[^>]+>", "", s)
    s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", s)
    return s[:max_len]


def sanitize_nested_dict(obj, max_keys=16, max_val_len=200):
    if not isinstance(obj, dict):
        return {}
    clean = {}
    for idx, (k, v) in enumerate(obj.items()):
        if idx >= max_keys:
            break
        clean_key = re.sub(r"[^a-zA-Z0-9_\-]", "", str(k))[:40]
        if not clean_key:
            continue
        clean_val = sanitize_text(v, max_len=max_val_len)
        if clean_val:
            clean[clean_key] = clean_val
    return clean


def normalize_mobile(raw_phone):
    s = re.sub(r"[\s\-\(\)]", "", str(raw_phone or "").strip())
    if s.startswith("+91"):
        s = s[3:]
    elif s.startswith("91") and len(s) == 12:
        s = s[2:]
    elif s.startswith("0") and len(s) == 11:
        s = s[1:]
    return s


def is_valid_email(email):
    return bool(re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", email))


def _csv_safe_cell(val):
    s = str(val if val is not None else "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def send_smtp_notification_async(confirmation, record):
    """Send optional email alert ONLY when valid SMTP settings exist in environment."""
    host = (os.getenv("SMTP_HOST") or "").strip()
    user = (os.getenv("SMTP_USER") or "").strip()
    password = (os.getenv("SMTP_PASS") or "").strip()
    recipient = (os.getenv("NOTIFICATION_EMAIL") or "teambklassociation0003@gmail.com").strip()
    if not (host and user and password and recipient):
        return

    port = int(os.getenv("SMTP_PORT", "587") or 587)
    use_tls = os.getenv("SMTP_USE_TLS", "true").strip().lower() != "false"

    def _worker():
        try:
            msg = EmailMessage()
            msg["Subject"] = f"[BKL Enquiry] {confirmation['loan_product']} ({confirmation['reference_id']})"
            msg["From"] = user
            msg["To"] = recipient
            msg.set_content(
                "New customer enquiry recorded via BKL Association website:\n\n"
                f"Reference ID : {confirmation['reference_id']}\n"
                f"Product      : {record['loan_product']}\n"
                f"Applicant    : {record['applicant_name']}\n"
                f"Loan Amount  : {record.get('loan_amount') or 'N/A'}\n"
                f"City         : {record.get('city') or 'N/A'}\n"
                f"Created At   : {confirmation['created_at']}\n\n"
                "Please view complete contact details inside the protected enquiry records."
            )
            with smtplib.SMTP(host, port, timeout=10) as server:
                if use_tls:
                    server.starttls()
                server.login(user, password)
                server.send_message(msg)
        except Exception:
            # Never fail customer HTTP response if SMTP relay encounters a transient issue
            pass

    threading.Thread(target=_worker, daemon=True).start()


def calculate_emi(principal, annual_rate, tenure_years):
    try:
        principal = float(principal)
        annual_rate = float(annual_rate)
        tenure_years = float(tenure_years)
        if principal <= 0 or tenure_years <= 0:
            return None
        monthly_rate = annual_rate / (12 * 100)
        tenure_months = tenure_years * 12
        if monthly_rate == 0:
            emi = principal / tenure_months
        else:
            factor = (1 + monthly_rate) ** tenure_months
            emi = principal * monthly_rate * factor / (factor - 1)
        total_payment = emi * tenure_months
        total_interest = total_payment - principal
        return {
            "emi": round(emi, 2),
            "total_payment": round(total_payment, 2),
            "total_interest": round(total_interest, 2),
            "principal": round(principal, 2),
        }
    except (ValueError, ZeroDivisionError):
        return None


def extract_emi_params(message):
    crore_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:crores?|cr)\b", message, re.IGNORECASE)
    lakh_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|l)\b", message, re.IGNORECASE)
    rate_match = re.search(r"(\d+(?:\.\d+)?)\s*%", message)
    tenure_match = re.search(r"(\d+)\s*(?:years?|yrs?)\b", message, re.IGNORECASE)

    params = {}
    if crore_match:
        params["amount"] = float(crore_match.group(1)) * 10000000
    elif lakh_match:
        params["amount"] = float(lakh_match.group(1)) * 100000
    if rate_match:
        params["rate"] = float(rate_match.group(1))
    if tenure_match:
        params["tenure"] = float(tenure_match.group(1))
    return params if params else None


def call_openai_chat(messages_list, api_key):
    """Call OpenAI Chat Completions REST API using stdlib urllib (zero extra SDK dependency)."""
    body = json.dumps(
        {
            "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            "messages": messages_list,
            "max_tokens": 320,
            "temperature": 0.5,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    return payload["choices"][0]["message"]["content"]


def generate_fallback_chat_reply(raw_message, ui_lang="en"):
    msg = raw_message.lower()
    is_tanglish = any(
        w in msg
        for w in (
            "veedu", "veetu", "veetuku", "kadan", "evlo", "evalavu", "venum", "epdi",
            "sollunga", "kadai", "sothu", "pathi", "kidaikum", "enna document", "vatti"
        )
    )
    is_ta = (ui_lang == "ta") or bool(re.search(r"[\u0B80-\u0BFF]", raw_message))

    if any(k in msg for k in ("product", "all loan", "what loans", "offer", "கடன் வகை", "loan pathi", "ella loan")):
        if is_ta:
            return (
                "பிகேஎல் அசோசியேஷன் 7 நிதி தயாரிப்புகளில் ஆலோசனை வழங்குகிறது:\n"
                "1. வீட்டுக் கடன்: ₹5 லட்சம் – ₹5 கோடி\n"
                "2. சொத்து மீதான கடன் (LAP): ₹5 லட்சம் – ₹1.25 கோடி\n"
                "3. தனிநபர் கடன் (Personal Loan): ₹5 லட்சம் – ₹25 லட்சம்\n"
                "4. வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்\n"
                "5. LAP பேலன்ஸ் டிரான்ஸ்ஃபர்\n"
                "6. வணிக சொத்து கொள்முதல் கடன் (தகுதி & சொத்து மதிப்பிற்கு ஏற்ப)\n"
                "7. வணிக அடமானக் கடன் (தகுதி & சொத்து மதிப்பிற்கு ஏற்ப)\n"
                "தொடர்பு: 8072294235 | teambklassociation0003@gmail.com"
            )
        return (
            "BKL Association assists with 7 financial products:\n"
            "1. Home Loan (₹5 Lakhs – ₹5 Crores)\n"
            "2. Loan Against Property / LAP (₹5 Lakhs – ₹1.25 Crores)\n"
            "3. Personal Loan (₹5 Lakhs – ₹25 Lakhs)\n"
            "4. Home Loan Balance Transfer\n"
            "5. LAP Balance Transfer\n"
            "6. Commercial Property Purchase (Subject to property valuation & lender eligibility)\n"
            "7. Commercial Mortgage (Subject to property valuation, lender policy & applicant eligibility)\n\n"
            "Call 8072294235 or visit apply.html to submit an enquiry."
        )

    if any(k in msg for k in ("balance transfer", "transfer", "refinance", "பேலன்ஸ்")):
        if "lap" in msg or "against property" in msg or "சொத்து" in msg or "sothu" in msg:
            if is_ta:
                return (
                    "LAP பேலன்ஸ் டிரான்ஸ்ஃபர்: ஏற்கனவே உள்ள சொத்து மீதான கடனை (LAP) மற்றொரு வங்கிக்கு மாற்றுவதற்கான ஆலோசனை "
                    "மற்றும் மாதிரி ஒப்பீட்டு கால்குலேட்டரை வழங்குகிறோம். வட்டி சேமிப்பு மற்றும் ஒப்புதல் வங்கி மதிப்பீட்டிற்கு உட்பட்டது. "
                    "தொடர்புக்கு: 8072294235."
                )
            return (
                "LAP Balance Transfer allows refinancing your existing Loan Against Property to explore revised terms. "
                "Savings are indicative estimates only and depend strictly on property valuation and lender policy. "
                "Call 8072294235 or visit lap-balance-transfer.html."
            )
        if is_ta:
            return (
                "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்: ஏற்கனவே உள்ள வீட்டுக் கடனை மாற்றும் வசதிக்கான ஆலோசனை மற்றும் EMI ஒப்பீட்டு "
                "கால்குலேட்டர் வழங்குகிறோம். வட்டி சேமிப்பு வங்கி மதிப்பீட்டிற்கு உட்பட்டது. தொடர்புக்கு: 8072294235."
            )
        return (
            "We facilitate enquiries for both Home Loan Balance Transfer and LAP Balance Transfer. "
            "Interest savings and terms are indicative estimates only and depend strictly on lender assessment. "
            "Call 8072294235 or visit home-loan-balance-transfer.html."
        )

    if any(k in msg for k in ("personal", "தனிநபர்", "thaninabar")):
        if is_ta:
            return (
                "தனிநபர் கடன் (Personal Loan): ₹5 லட்சம் – ₹25 லட்சம் வரை மாத சம்பளம் பெறுவோர், சுயதொழில் வல்லுநர்கள் மற்றும் "
                "வணிக உரிமையாளர்களுக்கு சொத்து அடமானமின்றி வழங்கப்படுகிறது (வங்கி தகுதிக்கு உட்பட்டது). அழைக்கவும்: 8072294235."
            )
        if is_tanglish:
            return (
                "Personal Loan ₹5 Lakhs – ₹25 Lakhs kidaikum (salaried & self-employed-ku, property collateral illama). "
                "Eligibility & documents-ku 8072294235 call pannunga allathu personal-loan.html paarunga."
            )
        return (
            "Personal Loan covers ₹5 Lakhs – ₹25 Lakhs for salaried employees, self-employed professionals, "
            "and business owners, subject to lender underwriting. Call 8072294235 or visit personal-loan.html."
        )

    if any(k in msg for k in ("commercial purchase", "commercial property purchase", "shop loan", "kadai")):
        if is_ta:
            return (
                "வணிக சொத்து கொள்முதல் கடன்: வணிக கட்டிடம் அல்லது கடை வாங்க விரும்புகிறீர்களா? நிலையான குறைந்தபட்ச/அதிகபட்ச வரம்பு இல்லை; "
                "கடன் தொகை சொத்து மதிப்பு மற்றும் வங்கி தகுதிக்கு உட்பட்டது. விவரங்களுக்கு: 8072294235."
            )
        return (
            "Looking to purchase a commercial property? BKL Association can help you explore suitable financing "
            "options based on property value, applicant eligibility and lender requirements. Loan amount is subject to "
            "property valuation and lender eligibility. Call 8072294235 for details."
        )

    if any(k in msg for k in ("commercial mortgage", "commercial", "வணிக")):
        if is_ta:
            return (
                "வணிக அடமானக் கடன் (Commercial Mortgage): உங்கள் வணிக சொத்தின் மீது நிதி பெறுவதற்கு நிலையான கடன் வரம்பு இல்லை; "
                "கடன் தொகை சொத்து மதிப்பீடு, வங்கி கொள்கை மற்றும் விண்ணப்பதாரர் தகுதிக்கு உட்பட்டது. அழைக்கவும்: 8072294235."
            )
        return (
            "Unlock the financial potential of your commercial property. Explore mortgage financing options with BKL "
            "Association, subject to property valuation, lender policy and applicant eligibility. Call 8072294235."
        )

    if any(k in msg for k in ("home loan", "வீட்டு", "veedu", "veetu", "veetuku")):
        if is_ta:
            return (
                "வீட்டுக் கடன்: ₹5 லட்சம் – ₹5 கோடி வரை சம்பளம் பெறுவோர் மற்றும் சுயதொழில் செய்வோருக்கு வழங்குகிறோம். "
                "தகுதியான விண்ணப்பதாரர்களுக்கு ITR/GST மற்றும் கட்டிடத் திட்ட அனுமதி இல்லாத விருப்பங்களும் வங்கி விதிமுறைகளுக்கு ஏற்ப "
                "பரிசீலிக்கப்படும். அழைக்கவும்: 8072294235."
            )
        if is_tanglish:
            return (
                "Home Loan ₹5 Lakhs – ₹5 Crores range-la iruku (salaried & self-employed-ku). Eligible applicants-ku without "
                "ITR/GST & building plan options lender policy-ku etra mari irukkum. Call 8072294235 or visit apply.html."
            )
        return (
            "Home Loan range is ₹5 Lakhs – ₹5 Crores for salaried and self-employed applicants, including options "
            "without ITR/GST or building plan where applicable (subject to lender policy). Call 8072294235."
        )

    if any(k in msg for k in ("lap", "against property", "சொத்து", "sothu")):
        if is_ta:
            return (
                "சொத்து மீதான கடன் (LAP): ₹5 லட்சம் – ₹1.25 கோடி வரை குடியிருப்பு மற்றும் வணிக சொத்துக்கள் மீது வழங்குகிறோம் "
                "(சொத்து மதிப்பீடு மற்றும் திருப்பிச் செலுத்தும் தகுதிக்கு உட்பட்டது). அழைக்கவும்: 8072294235."
            )
        if is_tanglish:
            return (
                "Loan Against Property (LAP) ₹5 Lakhs – ₹1.25 Crores varai residential & commercial property meedhu kidaikum, "
                "property valuation & repayment eligibility base panni. Call 8072294235."
            )
        return (
            "Loan Against Property (LAP) covers ₹5 Lakhs – ₹1.25 Crores against eligible residential or commercial "
            "properties, subject to valuation and repayment eligibility. Call 8072294235."
        )

    if any(k in msg for k in ("document", "kyc", "ஆவணம்", "ஆவணங்கள்", "enna document")):
        if is_ta:
            return (
                "பொதுவான ஆவணங்கள்: PAN, ஆதார், 6 மாத வங்கி கணக்கு அறிக்கை, சம்பளச் சீட்டு / வருமான ஆதாரம் மற்றும் சொத்து ஆவணங்கள் "
                "(வகை & வங்கி விதிகளுக்கு ஏற்ப மாறுபடும்). விவரங்களுக்கு: 8072294235."
            )
        return (
            "Typical checklist: PAN, Aadhaar, latest 6 months bank statements, salary slips or business/income proof, "
            "and property title papers where applicable (subject to lender requirements). Call 8072294235."
        )

    if any(k in msg for k in ("contact", "phone", "call", "email", "தொடர்பு", "apply", "epdi")):
        if is_ta:
            return (
                "தொடர்பு கொள்ள: தொலைபேசி 8072294235 | மின்னஞ்சல் teambklassociation0003@gmail.com | "
                "திங்கள்–சனி காலை 9:30 – மாலை 6:30. ஆன்லைனில் விண்ணப்பிக்க apply.html பக்கத்தைப் பயன்படுத்தவும்."
            )
        return (
            "You can apply online at apply.html or reach BKL Association directly at 8072294235 or "
            "teambklassociation0003@gmail.com (Mon–Sat, 9:30 AM – 6:30 PM IST)."
        )

    if is_ta:
        return (
            "வணக்கம்! பிகேஎல் அசோசியேஷன்: வீட்டுக் கடன் (₹5L–₹5Cr), LAP (₹5L–₹1.25Cr), தனிநபர் கடன் (₹5L–₹25L), "
            "பேலன்ஸ் டிரான்ஸ்ஃபர் மற்றும் வணிக சொத்து கடன்களில் ஆலோசனை வழங்குகிறோம். அழைக்கவும்: 8072294235."
        )
    if is_tanglish:
        return (
            "Vanakkam! BKL Association Home Loan (₹5L–₹5Cr), LAP (₹5L–₹1.25Cr), Personal Loan (₹5L–₹25L), Balance Transfer "
            "& Commercial Finance-la help panrom. Enna loan venum nu sollunga allathu 8072294235 call pannunga."
        )
    return (
        "Thank you for contacting BKL Association. We assist with Home Loan, LAP, Personal Loan, Balance Transfers, "
        "and Commercial Finance across Tamil Nadu. Call 8072294235 or email teambklassociation0003@gmail.com."
    )


def _serializer():
    return URLSafeTimedSerializer(app.config["SECRET_KEY"], salt="bkl-admin-auth")


def _admin_token_ttl():
    return int(os.getenv("ADMIN_TOKEN_TTL_SECONDS", str(8 * 3600)) or (8 * 3600))


def require_admin_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Authentication required."}), 401
        token = auth_header[7:].strip()
        try:
            payload = _serializer().loads(token, max_age=_admin_token_ttl())
        except SignatureExpired:
            return jsonify({"error": "Session token expired. Please log in again."}), 401
        except BadSignature:
            return jsonify({"error": "Invalid authentication token."}), 401
        token_jti = payload.get("jti")
        if db.is_token_revoked(token_jti):
            return jsonify({"error": "Session logged out. Please sign in again."}), 401
        request.admin_user = payload.get("sub")
        request.admin_jti = token_jti
        return fn(*args, **kwargs)

    return wrapper


# Bootstrap DB and optional admin credentials at module load
db.init_db()
_env_admin_user = os.getenv("ADMIN_USERNAME", "").strip()
_env_admin_pass = os.getenv("ADMIN_PASSWORD", "").strip()
if _env_admin_user and _env_admin_pass:
    db.bootstrap_admin_from_env(_env_admin_user, _env_admin_pass)


@app.route("/api/enquiries", methods=["POST"])
def create_enquiry_endpoint():
    """Validate and persist a full 7-product or General Contact enquiry into SQLite."""
    if not check_rate_limit("enquiries", max_requests=20, window_seconds=300):
        return jsonify({"error": "Too many submissions from your connection. Please wait a few minutes or call 8072294235."}), 429

    data = request.get_json(silent=True) or {}

    loan_product = sanitize_text(data.get("loan_product"), max_len=80)
    if loan_product not in db.ALLOWED_PRODUCTS:
        return jsonify({"error": "Please select a valid supported loan product."}), 400

    applicant_name = sanitize_text(data.get("applicant_name"), max_len=120)
    if len(applicant_name) < 2:
        return jsonify({"error": "Please enter applicant full name."}), 400

    mobile = normalize_mobile(data.get("mobile"))
    if not re.match(r"^[6-9]\d{9}$", mobile):
        return jsonify({"error": "Please enter a valid 10-digit Indian mobile number."}), 400

    email = sanitize_text(data.get("email"), max_len=150)
    if loan_product != "General Contact":
        if not email or not is_valid_email(email):
            return jsonify({"error": "Please provide a valid email address."}), 400
    elif email and not is_valid_email(email):
        return jsonify({"error": "Please provide a valid email address."}), 400

    if not data.get("consent"):
        return jsonify({"error": "Customer consent is required to submit an enquiry."}), 400

    raw_amount = sanitize_text(data.get("loan_amount"), max_len=40)
    min_amt, max_amt = PRODUCT_LIMITS.get(loan_product, (None, None))
    clean_amount_str = ""
    if raw_amount:
        numeric_raw = re.sub(r"[,\s₹]", "", raw_amount)
        try:
            amt_num = float(numeric_raw)
        except ValueError:
            return jsonify({"error": "Loan amount must be a valid numeric value."}), 400
        if amt_num <= 0:
            return jsonify({"error": "Loan amount must be greater than zero."}), 400
        if min_amt is not None and amt_num < min_amt:
            return jsonify({"error": f"Minimum loan amount for {loan_product} is ₹{min_amt:,.0f}."}), 400
        if max_amt is not None and amt_num > max_amt:
            return jsonify({"error": f"Maximum confirmed limit for {loan_product} is ₹{max_amt:,.0f}."}), 400
        clean_amount_str = str(int(amt_num))
    elif min_amt is not None:
        return jsonify({"error": f"Loan amount is required for {loan_product}."}), 400

    # Prevent accidental rapid duplicate submissions
    existing = db.find_recent_duplicate(mobile, loan_product, window_minutes=10)
    if existing:
        return jsonify(
            {
                "error": (
                    f"An identical {loan_product} enquiry was already recorded recently "
                    f"(Reference ID: {existing['reference_id']}). Our advisor will reach out shortly."
                ),
                "reference_id": existing["reference_id"],
                "duplicate": True,
            }
        ), 409

    record = {
        "applicant_name": applicant_name,
        "mobile": mobile,
        "email": email,
        "loan_product": loan_product,
        "loan_amount": clean_amount_str,
        "employment_type": sanitize_text(data.get("employment_type"), max_len=60),
        "monthly_income": sanitize_text(data.get("monthly_income"), max_len=40),
        "existing_emi": sanitize_text(data.get("existing_emi"), max_len=40),
        "city": sanitize_text(data.get("city"), max_len=80),
        "property_details": sanitize_nested_dict(data.get("property_details")),
        "existing_loan_details": sanitize_nested_dict(data.get("existing_loan_details")),
        "additional_notes": sanitize_text(data.get("additional_notes"), max_len=500),
        "source": sanitize_text(data.get("source") or "website", max_len=30),
    }

    confirmation = db.create_enquiry(record)
    send_smtp_notification_async(confirmation, record)
    print(f"Enquiry stored: {confirmation['reference_id']} ({confirmation['loan_product']})")

    return jsonify(
        {
            "success": True,
            "reference_id": confirmation["reference_id"],
            "status": confirmation["status"],
            "loan_product": confirmation["loan_product"],
            "created_at": confirmation["created_at"],
            "message": "Your enquiry has been saved securely.",
        }
    ), 201


@app.route("/api/save-lead", methods=["POST"])
def save_lead():
    """Backward-compatible chatbot callback endpoint persisted to SQLite enquiries."""
    if not check_rate_limit("save_lead", max_requests=20, window_seconds=300):
        return jsonify({"error": "Rate limit exceeded. Please wait before trying again."}), 429

    data = request.get_json(silent=True) or {}
    name = sanitize_text(data.get("name") or data.get("applicant_name"), max_len=120)
    phone = normalize_mobile(data.get("phone") or data.get("mobile"))
    loan_type = sanitize_text(data.get("loan_type") or data.get("loan_product"), max_len=80)

    if not name or not phone or not loan_type:
        return jsonify({"error": "Missing required callback fields (name, phone, loan_type)."}), 400
    if not re.match(r"^[6-9]\d{9}$", phone):
        return jsonify({"error": "Please enter a valid 10-digit Indian mobile number."}), 400
    if loan_type not in db.ALLOWED_PRODUCTS:
        return jsonify({"error": "Please select a valid loan product."}), 400

    existing = db.find_recent_duplicate(phone, loan_type, window_minutes=10)
    if existing:
        return jsonify(
            {
                "success": True,
                "reference_id": existing["reference_id"],
                "message": "Your callback enquiry is already recorded. Our advisor will reach out shortly.",
            }
        ), 200

    record = {
        "applicant_name": name,
        "mobile": phone,
        "email": sanitize_text(data.get("email"), max_len=150),
        "loan_product": loan_type,
        "loan_amount": sanitize_text(data.get("loan_amount"), max_len=40),
        "employment_type": "Chatbot Lead",
        "additional_notes": sanitize_text(data.get("notes") or "", max_len=300),
        "source": "chatbot",
    }
    confirmation = db.create_enquiry(record)
    send_smtp_notification_async(confirmation, record)
    print(f"Chatbot lead stored: {confirmation['reference_id']} ({confirmation['loan_product']})")

    return jsonify(
        {
            "success": True,
            "reference_id": confirmation["reference_id"],
            "message": "Thank you! Your enquiry has been recorded and our team will contact you shortly.",
        }
    ), 201


@app.route("/api/chat", methods=["POST"])
def chat():
    """Bilingual 7-product financial advisory chat endpoint."""
    if not check_rate_limit("chat", max_requests=45, window_seconds=60):
        return jsonify({"error": "Too many messages sent. Please wait a minute before trying again."}), 429

    data = request.get_json(silent=True) or {}
    user_message = sanitize_text(data.get("message"), max_len=500)
    session_id = sanitize_text(data.get("session_id") or "default", max_len=80)
    ui_lang = sanitize_text(data.get("lang") or "en", max_len=10).lower()

    if not user_message:
        return jsonify({"error": "Message cannot be empty."}), 400

    with _CHAT_LOCK:
        if session_id not in conversations:
            conversations[session_id] = [{"role": "system", "content": SYSTEM_PROMPT}]
        conversations[session_id].append({"role": "user", "content": user_message})
        history_snapshot = list(conversations[session_id][-10:])

    # Fast deterministic EMI answer when calculation intent is detected
    msg_lower = user_message.lower()
    if any(k in msg_lower for k in ("emi", "calculate", "monthly payment", "மாத தவணை")):
        emi_params = extract_emi_params(user_message)
        if emi_params and "amount" in emi_params:
            amount = emi_params["amount"]
            rate = emi_params.get("rate", 9.0)
            tenure = emi_params.get("tenure", 20)
            emi_result = calculate_emi(amount, rate, tenure)
            if emi_result:
                reply = (
                    f"Indicative EMI Calculation for ₹{amount:,.0f} at {rate}% p.a. over {int(tenure)} years:\n\n"
                    f"• Estimated Monthly EMI: ₹{emi_result['emi']:,.0f}\n"
                    f"• Total Interest Payable: ₹{emi_result['total_interest']:,.0f}\n"
                    f"• Total Repayment: ₹{emi_result['total_payment']:,.0f}\n\n"
                    "*Mathematical estimate only. Actual interest rates depend on lender policy. Call 8072294235 for personalised guidance.*"
                )
                with _CHAT_LOCK:
                    conversations[session_id].append({"role": "assistant", "content": reply})
                return jsonify({"response": reply, "timestamp": datetime.now(timezone.utc).isoformat()})

    # Optional OpenAI integration via urllib if configured
    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if api_key and "your_openai_api_key" not in api_key.lower():
        try:
            bot_message = call_openai_chat(history_snapshot, api_key)
        except Exception:
            bot_message = generate_fallback_chat_reply(user_message, ui_lang=ui_lang)
    else:
        bot_message = generate_fallback_chat_reply(user_message, ui_lang=ui_lang)

    with _CHAT_LOCK:
        conversations[session_id].append({"role": "assistant", "content": bot_message})
        if len(conversations[session_id]) > 20:
            conversations[session_id] = [conversations[session_id][0]] + conversations[session_id][-19:]

    return jsonify({"response": bot_message, "timestamp": datetime.now(timezone.utc).isoformat()})


# ---------------------------------------------------------------------------
# Protected Admin Preparation APIs (Phase 8 UI intentionally deferred)
# ---------------------------------------------------------------------------
@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    if not check_rate_limit("admin_login", max_requests=10, window_seconds=300):
        return jsonify({"error": "Too many login attempts. Please wait 5 minutes."}), 429

    data = request.get_json(silent=True) or {}
    username = sanitize_text(data.get("username"), max_len=80)
    password = str(data.get("password") or "")
    if not db.verify_admin_credentials(username, password):
        return jsonify({"error": "Invalid administrator credentials."}), 401

    ttl = _admin_token_ttl()
    token = _serializer().dumps({"sub": username, "jti": secrets.token_hex(16)})
    return jsonify({"token": token, "username": username, "expires_in_seconds": ttl})


@app.route("/api/admin/session", methods=["GET"])
@require_admin_auth
def admin_session():
    return jsonify({"authenticated": True, "username": request.admin_user})


@app.route("/api/admin/logout", methods=["POST"])
@require_admin_auth
def admin_logout():
    expires_at = time.time() + _admin_token_ttl()
    db.revoke_token(request.admin_jti, expires_at)
    return jsonify({"success": True, "message": "Signed out cleanly."})


@app.route("/api/admin/enquiries", methods=["GET"])
@require_admin_auth
def admin_list_enquiries():
    status = sanitize_text(request.args.get("status"), max_len=30)
    product = sanitize_text(request.args.get("product"), max_len=80)
    search = sanitize_text(request.args.get("q"), max_len=80)
    limit = request.args.get("limit", default=100, type=int)
    offset = request.args.get("offset", default=0, type=int)

    result = db.list_enquiries(status=status, product=product, search=search, limit=limit, offset=offset)
    result["stats"] = db.get_enquiry_stats()
    return jsonify(result)


@app.route("/api/admin/enquiries/<reference_id>/status", methods=["PATCH"])
@require_admin_auth
def admin_update_status(reference_id):
    safe_ref = sanitize_text(reference_id, max_len=40)
    data = request.get_json(silent=True) or {}
    new_status = sanitize_text(data.get("status"), max_len=30)
    admin_notes = sanitize_text(data.get("admin_notes"), max_len=500) if "admin_notes" in data else None

    if new_status not in db.ALLOWED_STATUSES:
        return jsonify({"error": f"Status must be one of: {', '.join(db.ALLOWED_STATUSES)}"}), 400

    updated = db.update_enquiry_status(safe_ref, new_status, admin_notes=admin_notes)
    if not updated:
        return jsonify({"error": "Enquiry reference ID not found."}), 404
    return jsonify({"success": True, "enquiry": updated})


@app.route("/api/admin/enquiries/export.csv", methods=["GET"])
@require_admin_auth
def admin_export_csv():
    status = sanitize_text(request.args.get("status"), max_len=30)
    product = sanitize_text(request.args.get("product"), max_len=80)
    search = sanitize_text(request.args.get("q"), max_len=80)
    data = db.list_enquiries(status=status, product=product, search=search, limit=500, offset=0)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Reference ID",
        "Applicant Name",
        "Mobile",
        "Email",
        "Loan Product",
        "Loan Amount",
        "Employment Type",
        "Monthly Income",
        "Existing EMI",
        "City",
        "Status",
        "Source",
        "Created At",
        "Additional Notes",
        "Admin Notes",
    ])
    for item in data["items"]:
        writer.writerow([
            _csv_safe_cell(item["reference_id"]),
            _csv_safe_cell(item["applicant_name"]),
            _csv_safe_cell(item["mobile"]),
            _csv_safe_cell(item["email"]),
            _csv_safe_cell(item["loan_product"]),
            _csv_safe_cell(item["loan_amount"]),
            _csv_safe_cell(item["employment_type"]),
            _csv_safe_cell(item["monthly_income"]),
            _csv_safe_cell(item["existing_emi"]),
            _csv_safe_cell(item["city"]),
            _csv_safe_cell(item["status"]),
            _csv_safe_cell(item["source"]),
            _csv_safe_cell(item["created_at"]),
            _csv_safe_cell(item["additional_notes"]),
            _csv_safe_cell(item.get("admin_notes", "")),
        ])

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=bkl_enquiries_export.csv"},
    )


@app.route("/api/health", methods=["GET"])
@app.route("/health", methods=["GET"])
def health():
    db_ok = db.check_db_health()
    return jsonify(
        {
            "status": "healthy" if db_ok else "degraded",
            "database": "connected" if db_ok else "error",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    ), 200 if db_ok else 503


@app.errorhandler(404)
def handle_not_found(_err):
    return jsonify({"error": "Endpoint not found."}), 404


@app.errorhandler(405)
def handle_method_not_allowed(_err):
    return jsonify({"error": "HTTP method not allowed on this endpoint."}), 405


@app.errorhandler(413)
def handle_payload_too_large(_err):
    return jsonify({"error": "Request payload exceeds the 64 KB limit."}), 413


@app.errorhandler(500)
def handle_internal_error(_err):
    return jsonify({"error": "Internal server error. Please try again or call 8072294235."}), 500


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_ENV", "").lower() == "development"
    print(f"Starting BKL Association Flask API on port {port} (debug={debug})")
    app.run(host="127.0.0.1", port=port, debug=debug)
