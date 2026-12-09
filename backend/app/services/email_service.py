import smtplib
from email.message import EmailMessage
from html import escape
from typing import Iterable
from datetime import datetime

from app.core.config import settings
from app.services.order_access import create_order_email_access_token


class EmailOTPDeliveryError(RuntimeError):
    pass


def send_customer_login_otp(email: str, code: str) -> None:
    if not all((settings.SMTP_HOST, settings.SMTP_USERNAME, settings.SMTP_PASSWORD)):
        raise EmailOTPDeliveryError("SMTP email delivery is not configured.")

    message = EmailMessage()
    message["Subject"] = "Your Jhyaap Station sign-in code"
    message["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
    message["To"] = email
    message.set_content(
        f"Your Jhyaap Station verification code is {code}.\n\n"
        f"It expires in {settings.OTP_EXPIRE_SECONDS // 60} minutes. "
        "If you did not request this code, you can ignore this email."
    )
    message.add_alternative(
        f"""
        <div style="max-width:480px;margin:0 auto;padding:24px;color:#2b2118;font-family:Arial,sans-serif;">
          <p style="margin:0 0 8px;color:#8a6a2f;font-size:12px;font-weight:700;letter-spacing:1px;">JHYAAP STATION</p>
          <h1 style="margin:0 0 16px;font-size:22px;">Your sign-in code</h1>
          <p style="margin:0 0 20px;line-height:1.6;">Enter this one-time code to sign in or create your account.</p>
          <p style="display:inline-block;margin:0 0 18px;padding:14px 20px;border:1px solid #e6dfd1;border-radius:8px;background:#faf8f3;font-size:28px;font-weight:700;letter-spacing:8px;">{code}</p>
          <p style="margin:0;color:#6b6258;font-size:13px;">This code expires in {settings.OTP_EXPIRE_SECONDS // 60} minutes. If you did not request it, ignore this email.</p>
        </div>
        """,
        subtype="html",
    )

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            refused_recipients = smtp.send_message(message)
            if refused_recipients:
                raise smtplib.SMTPRecipientsRefused(refused_recipients)
    except (OSError, smtplib.SMTPException) as error:
        raise EmailOTPDeliveryError("SMTP could not deliver the sign-in code.") from error


def send_order_notification(order: dict, customer_email: str | None = None) -> bool:
    if not all((settings.SMTP_HOST, settings.SMTP_USERNAME, settings.SMTP_PASSWORD)):
        print("Order email skipped: SMTP configuration is incomplete.")
        return False

    order_number = order.get("order_number") or "N/A"
    customer_name = order.get("customer_name") or "Unknown customer"
    customer_phone = order.get("customer_phone") or "N/A"
    alternative_phone = order.get("alternative_phone") or "N/A"
    delivery_address = order.get("delivery_address") or "N/A"
    total = float(order.get("total") or 0)
    subtotal = float(order.get("subtotal") or 0)
    delivery_fee = float(order.get("delivery_fee") or 0)
    discount = float(order.get("discount_amount") or 0)
    items: Iterable[dict] = order.get("items") or []
    try:
        placed_at = datetime.fromisoformat(str(order.get("created_at")).replace("Z", "+00:00"))
        placed_at_text = placed_at.strftime("%d %b %Y, %I:%M %p")
    except (TypeError, ValueError):
        placed_at_text = "Just now"
    item_rows = "".join(
        f"""
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #eee;color:#202124;">
            {escape(str(item.get('name') or 'Item'))}<br>
            <span style="color:#777;font-size:13px;">Qty {int(item.get('quantity') or 0)}</span>
          </td>
          <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;color:#202124;white-space:nowrap;">
            Rs {float(item.get('price') or 0) * int(item.get('quantity') or 0):,.2f}
          </td>
        </tr>
        """
        for item in items
    )

    subject = f"New Jhyaap Station order #{order_number}"
    frontend_origin = settings.FRONTEND_ORIGIN.rstrip("/") if settings.FRONTEND_ORIGIN else ""
    access_token = create_order_email_access_token(order)
    tracking_url = (
        f"{frontend_origin}/order-tracking?orderNumber={order_number}&accessToken={access_token}"
        if frontend_origin else ""
    )
    admin_tracking_url = tracking_url or ""
    text_body = (
        f"New order received\n\n"
        f"Order number: #{order_number}\n"
        f"Placed: {placed_at_text}\n"
        f"Order ID: {order.get('id')}\n"
        f"Customer: {customer_name}\n"
        f"Phone: {customer_phone}\n"
        f"Alternative phone: {alternative_phone}\n"
        f"Delivery address: {delivery_address}\n"
        f"Payment method: {order.get('payment_method') or 'N/A'}\n"
        f"Payment status: {order.get('payment_status') or 'N/A'}\n"
        f"Subtotal: Rs {subtotal:,.2f}\n"
        f"Discount: Rs {discount:,.2f}\n"
        f"Delivery fee: Rs {delivery_fee:,.2f}\n"
        f"Total: Rs {total:,.2f}\n"
        f"Items: " + ", ".join(
            f"{item.get('name')} x {item.get('quantity')}" for item in items
        )
        + (f"\n\nView your order: {admin_tracking_url}" if admin_tracking_url else "")
        + (f"\nTrack my order: {tracking_url}" if tracking_url else "")
    )
    html_body = f"""
    <div style="max-width:600px;margin:0 auto;background:#ffffff;color:#202124;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;">
      <div style="padding:28px 32px 18px;border-bottom:1px solid #eee;">
        <h1 style="margin:0;font-size:24px;line-height:1.25;color:#202124;">New order #{escape(str(order_number))}</h1>
      </div>
      <div style="padding:22px 32px;">
        <p style="margin:0 0 18px;"><strong>Placed:</strong> {escape(placed_at_text)}</p>
        <h2 style="margin:20px 0 8px;font-size:17px;">Customer & delivery</h2>
        <p style="margin:0 0 4px;"><strong>Customer:</strong> {escape(str(customer_name))}</p>
        <p style="margin:0 0 4px;"><strong>Phone:</strong> {escape(str(customer_phone))}</p>
        <p style="margin:0 0 4px;"><strong>Alternative phone:</strong> {escape(str(alternative_phone))}</p>
        <p style="margin:0 0 4px;"><strong>Address:</strong> {escape(str(delivery_address))}</p>
        <p style="margin:0 0 4px;"><strong>Payment:</strong> {escape(str(order.get('payment_method') or 'N/A'))}</p>
        <p style="margin:0 0 4px;"><strong>Payment status:</strong> {escape(str(order.get('payment_status') or 'N/A'))}</p>
        <p style="margin:0 0 18px;"><strong>Order ID:</strong> {escape(str(order.get('id') or 'N/A'))}</p>
        <h2 style="margin:20px 0 8px;font-size:17px;">Order details</h2>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">{item_rows}</table>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border-collapse:collapse;">
          <tr><td style="padding:5px 0;color:#777;">Subtotal</td><td style="padding:5px 0;text-align:right;">Rs {subtotal:,.2f}</td></tr>
          <tr><td style="padding:5px 0;color:#777;">Discount</td><td style="padding:5px 0;text-align:right;">- Rs {discount:,.2f}</td></tr>
          <tr><td style="padding:5px 0;color:#777;">Delivery fee</td><td style="padding:5px 0;text-align:right;">Rs {delivery_fee:,.2f}</td></tr>
          <tr><td style="padding:12px 0;border-top:1px solid #ddd;font-size:17px;font-weight:700;">Total</td><td style="padding:12px 0;border-top:1px solid #ddd;text-align:right;font-size:17px;font-weight:700;">Rs {total:,.2f}</td></tr>
        </table>
        {f'<p style="margin:24px 0 0;"><a href="{escape(tracking_url)}" style="display:inline-block;padding:12px 20px;border-radius:4px;background:#1a73e8;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;">View your order</a></p>' if tracking_url else ""}
        {f'<p style="margin:14px 0 0;"><a href="{escape(tracking_url)}" style="color:#1a73e8;text-decoration:underline;font-size:15px;font-weight:600;">Track my order</a></p>' if tracking_url else ""}
      </div>
    </div>
    """

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)

            admin_message = EmailMessage()
            admin_message["Subject"] = subject
            admin_message["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
            admin_message["To"] = settings.ORDER_NOTIFICATION_EMAIL
            admin_message.set_content(text_body)
            admin_message.add_alternative(html_body, subtype="html")
            refused_recipients = smtp.send_message(admin_message)
            if refused_recipients:
                raise smtplib.SMTPRecipientsRefused(refused_recipients)

            normalized_customer_email = (customer_email or "").strip()
            if normalized_customer_email and normalized_customer_email.lower() != settings.ORDER_NOTIFICATION_EMAIL.lower():
                customer_message = EmailMessage()
                customer_message["Subject"] = f"Your order is confirmed — #{order_number}"
                customer_message["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
                customer_message["To"] = normalized_customer_email
                customer_message.set_content(
                    "Hi there,\n\n"
                    "We've accepted your order and we're getting it ready. "
                    "A confirmation email has been sent to you.\n\n"
                    f"Jhyaap Station order number: #{order_number}\n"
                    f"Placed: {placed_at_text}\n"
                    + (f"\nView your order: {tracking_url}\n\n" if tracking_url else "")
                    + (f"Track my order: {tracking_url}\n" if tracking_url else "")
                    + f"\nUse order number #{order_number} for manual tracking."
                )
                customer_message.add_alternative(
                    f"""
                    <div style="max-width:600px;margin:0 auto;background:#ffffff;color:#202124;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;">
                      <div style="padding:28px 32px 18px;border-bottom:1px solid #eee;">
                        <h1 style="margin:0;font-size:28px;line-height:1.25;font-weight:400;color:#202124;">Your order is confirmed</h1>
                      </div>
                      <div style="padding:22px 32px;">
                        <p style="margin:0 0 12px;">Hi there,</p>
                        <p style="margin:0 0 20px;">We&rsquo;ve accepted your order and we&rsquo;re getting it ready. A confirmation email has been sent to you.</p>
                        <div style="margin:18px 0;padding:16px 18px;border:1px solid #e5e5e5;border-radius:8px;background:#fafafa;">
                          <p style="margin:0;color:#777;font-size:13px;">Order number</p>
                          <p style="margin:2px 0 10px;font-size:24px;font-weight:700;color:#202124;">#{escape(str(order_number))}</p>
                          <p style="margin:0;color:#777;font-size:13px;">Placed on</p>
                          <p style="margin:2px 0 0;font-weight:600;">{escape(placed_at_text)}</p>
                        </div>
                        <p style="margin:0 0 20px;">Open your order to see the items, bill, delivery information, and live progress.</p>
                        {f'<p style="margin:24px 0 0;"><a href="{escape(tracking_url)}" style="display:inline-block;padding:12px 20px;border-radius:4px;background:#1a73e8;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;">View your order</a></p>' if tracking_url else ""}
                        {f'<p style="margin:14px 0 0;"><a href="{escape(tracking_url)}" style="color:#1a73e8;text-decoration:underline;font-size:15px;font-weight:600;">Track my order</a></p>' if tracking_url else ""}
                        <p style="margin:12px 0 0;color:#777;font-size:13px;">Use order number #{escape(str(order_number))} for manual tracking.</p>
                      </div>
                    </div>
                    """,
                    subtype="html",
                )
                refused_recipients = smtp.send_message(customer_message)
                if refused_recipients:
                    raise smtplib.SMTPRecipientsRefused(refused_recipients)
        return True
    except Exception as error:
        print(f"Order email failed: {error}")
        return False
