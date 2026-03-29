// backend/controllers/auth.js

const User = require('./../models/user');
const Profile = require('./../models/profile');
const otpGenerator = require('otp-generator'); // fixed typo
const OTP = require('../models/OTP');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const cookie = require('cookie');
const mailSender = require('../utils/mailSender');
const otpTemplate = require('../mail/templates/emailVerificationTemplate');
const { passwordUpdated } = require("../mail/templates/passwordUpdate");

// ================ SEND-OTP For Email Verification ================
exports.sendOTP = async (req, res) => {
    try {
        const { email } = req.body;

        // check user already exist
        const checkUserPresent = await User.findOne({ email });
        if (checkUserPresent) {
            console.log('(when otp generate) User already registered');
            return res.status(401).json({
                success: false,
                message: 'User is Already Registered'
            });
        }

        // generate OTP
        const otp = otpGenerator.generate(6, {
            upperCaseAlphabets: false,
            lowerCaseAlphabets: false,
            specialChars: false
        });

        const name = email.split('@')[0].split('.').map(part => part.replace(/\d+/g, '')).join(' ');
        console.log('Sending OTP for:', name);

        // store OTP in DB first
        const otpBody = await OTP.create({ email, otp });

        // send OTP in mail
        await mailSender(email, 'OTP Verification Email', otpTemplate(otp, name));

        // return response successfully
        res.status(200).json({
            success: true,
            otp,
            message: 'Otp sent successfully'
        });
    }
    catch (error) {
        console.log('Error while generating OTP - ', error);
        res.status(500).json({
            success: false,
            message: 'Error while generating OTP',
            error: error.message
        });
    }
};

// ================ SIGNUP ================
exports.signup = async (req, res) => {
    try {
        const { firstName, lastName, email, password, confirmPassword,
            accountType, contactNumber, otp } = req.body;
            console.log("BACKEND accountType:", accountType);

        if (!firstName || !lastName || !email || !password || !confirmPassword || !accountType || !otp) {
            return res.status(401).json({
                success: false,
                message: 'All fields are required..!'
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Password & confirm password do not match'
            });
        }

        const checkUserAlreadyExits = await User.findOne({ email });
        if (checkUserAlreadyExits) {
            return res.status(400).json({
                success: false,
                message: 'User registered already, go to Login Page'
            });
        }

        // find most recent OTP stored for user in DB
        const recentOtp = await OTP.findOne({ email }).sort({ createdAt: -1 }).limit(1);
        if (!recentOtp || otp !== recentOtp.otp) {
            return res.status(400).json({
                success: false,
                message: 'Invalid or expired OTP'
            });
        }

        // hash password
        let hashedPassword = await bcrypt.hash(password, 10);

        // create profile details
        const profileDetails = await Profile.create({
            gender: null,
            dateOfBirth: null,
            about: null,
            contactNumber: null
        });

        // determine approval
       // let approved = "";
       // approved === "Instructor" ? (approved = false) : (approved = true);
         let approved = accountType === "Instructor" ? false : true;
        // create user
        const userData = await User.create({
            firstName,
            lastName,
            email,
            password: hashedPassword,
            contactNumber,
            accountType: accountType,
            additionalDetails: profileDetails._id,
            approved: approved,
            image: `https://api.dicebear.com/5.x/initials/svg?seed=${firstName} ${lastName}`
        });

        res.status(200).json({
            success: true,
            message: 'User Registered Successfully'
        });
    }
    catch (error) {
        console.log('Error while registering user (signup)', error);
        res.status(401).json({
            success: false,
            error: error.message,
            message: 'User cannot be registered, Please try again..!'
        });
    }
};

// ================ LOGIN ================
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        let user = await User.findOne({ email }).populate('additionalDetails');
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'You are not registered with us'
            });
        }

        if (await bcrypt.compare(password, user.password)) {
            const payload = {
                email: user.email,
                id: user._id,
                accountType: user.accountType
            };

            const token = jwt.sign(payload, process.env.JWT_SECRET, {
                expiresIn: "24h"
            });

            user = user.toObject();
            user.token = token;
            user.password = undefined;

            res.cookie('token', token, {
                expires: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
                httpOnly: true
            }).status(200).json({
                success: true,
                user,
                token,
                message: 'User logged in successfully'
            });
        } else {
            return res.status(401).json({
                success: false,
                message: 'Password not matched'
            });
        }
    }
    catch (error) {
        console.log('Error while Login user', error);
        res.status(500).json({
            success: false,
            error: error.message,
            message: 'Error while Login user'
        });
    }
};

// ================ CHANGE PASSWORD ================
exports.changePassword = async (req, res) => {
    try {
        const { oldPassword, newPassword, confirmNewPassword } = req.body;

        if (!oldPassword || !newPassword || !confirmNewPassword) {
            return res.status(403).json({
                success: false,
                message: 'All fields are required'
            });
        }

        const userDetails = await User.findById(req.user.id);
        const isPasswordMatch = await bcrypt.compare(oldPassword, userDetails.password);

        if (!isPasswordMatch) {
            return res.status(401).json({
                success: false,
                message: "Old password is Incorrect"
            });
        }

        if (newPassword !== confirmNewPassword) {
            return res.status(403).json({
                success: false,
                message: 'The password and confirm password do not match'
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const updatedUserDetails = await User.findByIdAndUpdate(req.user.id,
            { password: hashedPassword },
            { new: true }
        );

        // send email
        try {
            await mailSender(
                updatedUserDetails.email,
                'Password for your account has been updated',
                passwordUpdated(
                    updatedUserDetails.email,
                    `Password updated successfully for ${updatedUserDetails.firstName} ${updatedUserDetails.lastName}`
                )
            );
        } catch (error) {
            console.error("Error occurred while sending email:", error);
            return res.status(500).json({
                success: false,
                message: "Error occurred while sending email",
                error: error.message,
            });
        }

        res.status(200).json({
            success: true,
            message: 'Password changed successfully'
        });
    }
    catch (error) {
        console.log('Error while changing password', error);
        res.status(500).json({
            success: false,
            error: error.message,
            message: 'Error while changing password'
        });
    }

    // ================ RESET PASSWORD ================
exports.resetPassword = async (req, res) => {
    try {
        const { password, confirmPassword, token } = req.body;

        if (!password || !confirmPassword || !token) {
            return res.status(400).json({
                success: false,
                message: "All fields are required",
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "Passwords do not match",
            });
        }

        // find user by token
        const userDetails = await User.findOne({
            resetPasswordToken: token,
            resetPasswordTokenExpires: { $gt: Date.now() },
        });

        if (!userDetails) {
            return res.status(400).json({
                success: false,
                message: "Token is invalid or expired",
            });
        }

        // hash new password
        const hashedPassword = await bcrypt.hash(password, 10);

        // update password
        await User.findByIdAndUpdate(
            userDetails._id,
            {
                password: hashedPassword,
                resetPasswordToken: undefined,
                resetPasswordTokenExpires: undefined,
            },
            { new: true }
        );

        return res.status(200).json({
            success: true,
            message: "Password reset successful",
        });

    } catch (error) {
        console.log("RESET ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Error while resetting password",
        });
    }
};
};