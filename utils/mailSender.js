// backend/utils/mailSender.js
const nodemailer = require('nodemailer');
require('dotenv').config();

const mailSender = async (email, title, body) => {
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port: 587,         // Gmail TLS
      secure: false,     // false for TLS
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS,
      },
    });

    const info = await transporter.sendMail({
      from: `"StudyNotion LMS" <${process.env.MAIL_USER}>`,
      to: email,
      subject: title,
      html: body,
    });

    console.log('Email sent:', info.response);
    return info;
  } catch (error) {
    console.error('Error sending mail:', error);
    throw error; // important so backend doesn't hang
  }
};

module.exports = mailSender;