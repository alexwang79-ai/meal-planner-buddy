import nodemailer from 'nodemailer';

export async function sendAlertEmail(to: string, subject: string, body: string): Promise<boolean> {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass || !to.trim()) {
    return false; // Gracefully disabled when SMTP isn't configured
  }

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const from = process.env.SMTP_FROM?.trim() || user;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to,
      subject: `[Meal Planner] ${subject}`,
      text: body,
    });
    return true;
  } catch (err) {
    console.warn('Alert email failed:', (err as Error).message);
    return false;
  }
}
