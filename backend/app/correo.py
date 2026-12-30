"""Envío de correos por SMTP."""

import smtplib
import ssl
from email.message import EmailMessage

from . import config


def esta_configurado() -> bool:
    return bool(config.SMTP_SERVIDOR)


def enviar(destinatario: str, asunto: str, cuerpo: str) -> None:
    if config.SMTP_SERVIDOR == "consola":
        # Para pruebas: el correo se muestra en la terminal en lugar de enviarse.
        print(f"--- Correo para {destinatario}: {asunto}\n{cuerpo}\n---", flush=True)
        return

    mensaje = EmailMessage()
    mensaje["From"] = config.SMTP_REMITENTE
    mensaje["To"] = destinatario
    mensaje["Subject"] = asunto
    mensaje.set_content(cuerpo)

    contexto = ssl.create_default_context()
    if config.SMTP_PUERTO == 465:
        conexion = smtplib.SMTP_SSL(
            config.SMTP_SERVIDOR, config.SMTP_PUERTO, timeout=20, context=contexto
        )
    else:
        conexion = smtplib.SMTP(config.SMTP_SERVIDOR, config.SMTP_PUERTO, timeout=20)
    with conexion:
        if config.SMTP_PUERTO != 465:
            conexion.starttls(context=contexto)
        if config.SMTP_USUARIO:
            conexion.login(config.SMTP_USUARIO, config.SMTP_CLAVE)
        conexion.send_message(mensaje, to_addrs=[destinatario])
