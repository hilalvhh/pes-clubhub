import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '465'),
  secure: true, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendOTPEmail(email: string, otpCode: string) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('SMTP credentials are not set. OTP email will not be sent.');
    if (process.env.NODE_ENV === 'development') {
      console.log(`[OTP DEBUG] To: ${email} | Code: ${otpCode}`);
    }
    return { success: false, error: 'Email service not configured' };
  }

  try {
    const info = await transporter.sendMail({
      from: `"ClubHub" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: 'Verify your ClubHub account',
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome to ClubHub!</h2>
          <p>Please use the following code to verify your email address:</p>
          <div style="background: #f4f4f4; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 5px; border-radius: 8px;">
            ${otpCode}
          </div>
          <p>This code will expire in 10 minutes.</p>
          <p>If you didn't create an account, you can safely ignore this email.</p>
        </div>
      `,
    });

    return { success: true, data: info };
  } catch (err) {
    console.error('Email service error:', err);
    return { success: false, error: err };
  }
}
