import json
import smtplib
import urllib.request
from email.message import EmailMessage

from app.config import EMAIL_FROM, RESEND_API_KEY, SMTP_HOST, SMTP_PASSWORD, SMTP_PORT, SMTP_USER


def send_email(to: str, subject: str, body: str) -> None:
    try:
        if RESEND_API_KEY:
            _send_resend(to, subject, body)
        elif SMTP_HOST:
            _send_smtp(to, subject, body)
        else:
            print("\n" + "=" * 60)
            print("EMAIL NOT CONFIGURED - showing the email here instead")
            print(f"To: {to}")
            print(f"Subject: {subject}")
            print(body)
            print("=" * 60 + "\n")
    except Exception as exc:
        print(f"Could not send email to {to}: {exc}")


def _send_resend(to: str, subject: str, body: str) -> None:
    data = json.dumps({"from": EMAIL_FROM, "to": [to], "subject": subject, "text": body}).encode("utf-8")
    request = urllib.request.Request(
        "https://api.resend.com/emails",
        data=data,
        headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
        method="POST",
    )
    urllib.request.urlopen(request, timeout=15).read()


def _send_smtp(to: str, subject: str, body: str) -> None:
    message = EmailMessage()
    message["From"] = EMAIL_FROM
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
        server.starttls()
        if SMTP_USER:
            server.login(SMTP_USER, SMTP_PASSWORD)
        server.send_message(message)
