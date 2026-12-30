const dns = require('dns').promises;
const net = require('net');
const nodemailer = require('nodemailer');

const resolveSmtpHost = async (host) => {
  if (!host || net.isIP(host)) return host;
  try {
    const result = await dns.lookup(host, { family: 4 });
    return result.address || host;
  } catch (err) {
    console.warn(`[Email Service] OS IPv4 lookup failed for ${host}: ${err.message}`);
    return host;
  }
};

const sendEmail = async ({ to, subject, text, html }) => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.log(`[Email Service - Development Mock Mode] To: ${to} | Subject: ${subject}\nBody: ${text}`);
    return { sent: true, mode: 'development-mock', to, subject };
  }

  try {
    const resolvedHost = await resolveSmtpHost(SMTP_HOST);
    const transporter = nodemailer.createTransport({
      host: resolvedHost,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      servername: SMTP_HOST,
      tls: { servername: SMTP_HOST },
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });

    const fromAddress = process.env.SMTP_FROM || `"Surge Global Hiring Copilot" <${SMTP_USER}>`;

    await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text,
      html
    });
    console.log(`[Email Service - SMTP] Sent to ${to} | Subject: ${subject}`);
    return { sent: true, mode: 'smtp', to, subject };
  } catch (err) {
    console.warn(`[Email Service Fallback] SMTP error: ${err.message}`);
    return { sent: false, mode: 'fallback-log', to, subject, error: err.message };
  }
};

module.exports = { sendEmail };
