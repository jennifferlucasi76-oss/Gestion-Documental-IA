import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

const DEFAULT_FROM_EMAIL = "jennifferlucasi76@gmail.com";

export function isMailerConfigured(): boolean {
  return Boolean(process.env.SMTP_PASS?.trim());
}

export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  identification: string;
  resetUrl: string;
}): Promise<void> {
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpUser = (process.env.SMTP_USER?.trim() || DEFAULT_FROM_EMAIL);
  const smtpFrom = (process.env.SMTP_FROM?.trim() || DEFAULT_FROM_EMAIL);

  if (!smtpPass) {
    throw new Error(
      "El envío de correos aún no está activado: falta configurar las credenciales SMTP (SMTP_PASS) en el servidor."
    );
  }

  const isBrevo =
    smtpUser.includes("smtp-brevo.com") ||
    smtpPass.startsWith("xsmtpsib-") ||
    process.env.SMTP_HOST?.includes("brevo.com");

  const smtpHost =
    process.env.SMTP_HOST?.trim() ||
    (isBrevo ? "smtp-relay.brevo.com" : "smtp.gmail.com");

  const smtpPort = Number(
    process.env.SMTP_PORT?.trim() || (isBrevo ? "587" : "465")
  );

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  const attachments: Array<{
    filename: string;
    content: Buffer;
    cid: string;
  }> = [];

  try {
    const logoPath = path.join(process.cwd(), "public", "logo-ue-sanjose.png");
    const logoBuffer = await readFile(logoPath);
    attachments.push({
      filename: "logo-ue-sanjose.png",
      content: logoBuffer,
      cid: "logo-ue-sanjose",
    });
  } catch {
    // Continuar sin adjunto si no se encuentra el logo
  }

  const safeName = params.fullName.replace(/[<>&"]/g, "");
  const hasLogo = attachments.length > 0;

  const html = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Recuperación de Contraseña - Unidad Educativa San José</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F6F4F4;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#1F1718;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F6F4F4;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #EADCDF;box-shadow:0 12px 32px rgba(122,12,19,0.08);">
            <!-- Franja superior institucional -->
            <tr>
              <td style="background-color:#981018;padding:14px 28px;text-align:center;">
                <p style="margin:0;color:#FFFFFF;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">
                  Unidad Educativa San José • Guayaquil
                </p>
              </td>
            </tr>
            <tr>
              <td style="height:5px;background-color:#F8D000;font-size:0;line-height:0;">&nbsp;</td>
            </tr>

            <!-- Escudo y título -->
            <tr>
              <td style="padding:30px 32px 12px 32px;text-align:center;">
                ${
                  hasLogo
                    ? `<img src="cid:logo-ue-sanjose" alt="Unidad Educativa San José" width="110" style="display:block;margin:0 auto 14px auto;height:auto;max-width:110px;" />`
                    : ""
                }
                <h1 style="margin:0;color:#981018;font-size:21px;font-weight:700;">
                  Recuperación de Contraseña
                </h1>
                <p style="margin:6px 0 0 0;color:#6B6163;font-size:13px;">
                  Sistema de Gestión Documental Inteligente (SGDI-IA)
                </p>
              </td>
            </tr>

            <!-- Cuerpo del mensaje -->
            <tr>
              <td style="padding:18px 32px 26px 32px;font-size:14px;line-height:1.6;color:#2E2527;">
                <p style="margin:0 0 12px 0;">
                  Estimado/a <strong>${safeName}</strong> (C.I. <strong>${params.identification}</strong>),
                </p>
                <p style="margin:0 0 20px 0;">
                  Recibimos una solicitud para restablecer la contraseña de tu cuenta en el
                  <strong>Sistema de Gestión Documental</strong> de la Unidad Educativa San José.
                  Haz clic en el siguiente botón para crear una nueva contraseña segura:
                </p>

                <!-- Botón CTA -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0;">
                  <tr>
                    <td align="center">
                      <a href="${params.resetUrl}" target="_blank" rel="noopener noreferrer"
                        style="display:inline-block;background-color:#981018;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:13px 30px;border-radius:10px;border-bottom:3px solid #7A0C13;">
                        Restablecer mi contraseña
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- Aviso de seguridad 10 minutos / un solo uso -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#FEF9D6;border:1px solid #EBD37A;border-radius:12px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:12.5px;color:#594300;line-height:1.5;">
                      <strong>Importante por tu seguridad:</strong><br />
                      • Este enlace es <strong>temporal y caduca en 10 minutos</strong>.<br />
                      • Es de <strong>un solo uso</strong>: una vez que cambies tu contraseña, el enlace dejará de funcionar automáticamente.<br />
                      • Si no solicitaste este cambio, puedes ignorar este correo de forma segura.
                    </td>
                  </tr>
                </table>

                <p style="margin:18px 0 0 0;font-size:12px;color:#7A7072;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:
                </p>
                <p style="margin:6px 0 0 0;font-size:11.5px;word-break:break-all;color:#981018;">
                  <a href="${params.resetUrl}" style="color:#981018;text-decoration:underline;">${params.resetUrl}</a>
                </p>
              </td>
            </tr>

            <!-- Pie institucional -->
            <tr>
              <td style="background-color:#FBF9F9;border-top:1px solid #EADCDF;padding:16px 28px;text-align:center;font-size:11.5px;color:#8A8183;">
                Unidad Educativa San José • Sociedad de Beneficencia de Señoras de Guayaquil<br />
                Correo automático de seguridad — No responder a este mensaje.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from: `"Unidad Educativa San José - SGDI-IA" <${smtpFrom}>`,
    replyTo: smtpFrom,
    to: params.to,
    subject: "Recuperación de contraseña (válido por 10 min) — UE San José",
    text: `Hola ${params.fullName} (C.I. ${params.identification}),\n\nSolicitaste restablecer tu contraseña en el Sistema de Gestión Documental de la Unidad Educativa San José.\n\nAbre este enlace de un solo uso (válido por 10 minutos):\n${params.resetUrl}\n\nSi no solicitaste este cambio, ignora este mensaje.`,
    html,
    attachments,
  });
}
