import { OAuth2Client } from "google-auth-library";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { User } from "../auth/user.model.js";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { sendEmailVerificationEmail, sendPasswordResetEmail } from "../../services/email.service.js";
import { assertHuman } from "../../services/turnstile.service.js";
import { createCsrfToken, isCsrfToken } from "../../middleware/csrf.middleware.js";
import { getCookieOptions, getTokenCookieOptions } from "../../config/cookies.js";
import { isEmail } from "../../utils/validate.js";
import {
    hashRefreshToken,
    MIN_PASSWORD_LENGTH,
    refreshTokenMatches,
} from "./auth.security.js";

const RESET_EMAIL_COOLDOWN = 2 * 60 * 1000; // Per account

const generateAccessAndRefreshTokens = async (userId) => {
    try {
        const user = await User.findById(userId);
        const accessToken = user.generateAccessToken();
        const refreshToken = user.generateRefreshToken();

        user.refreshTokenHash = hashRefreshToken(refreshToken);
        user.refreshToken = undefined;
        await user.save({ validateBeforeSave: false });

        return { accessToken, refreshToken };
    } catch (error) {
        throw new ApiError(500, "Something went wrong while generating tokens");
    }
};

const clearAuthCookies = (res) => res
    .clearCookie("accessToken", getCookieOptions())
    .clearCookie("refreshToken", getCookieOptions());

export const getCsrfToken = asyncHandler(async (req, res) => {
    // Every tab shares the cookie, so a new token would break the other tabs
    const csrfToken = isCsrfToken(req.cookies?.csrfToken) ? req.cookies.csrfToken : createCsrfToken();

    return res
        .status(200)
        .cookie("csrfToken", csrfToken, { ...getCookieOptions(), httpOnly: false })
        .json(new ApiResponse(200, { csrfToken }, "CSRF token issued successfully"));
});

export const registerUser = asyncHandler(async (req, res) => {
    const { name, email, password, phone, turnstileToken } = req.body;

    await assertHuman(turnstileToken);

    if (!name?.trim() || !email?.trim() || !password) {
        throw new ApiError(400, "Name, email, and password are required");
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
        throw new ApiError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existedUser = await User.findOne({ email: normalizedEmail });
    if (existedUser) {
        throw new ApiError(409, "User with this email already exists");
    }

    const user = new User({
        name,
        email: normalizedEmail,
        password,
        phone,
        isEmailVerified: false,
    });
    const verificationToken = user.createEmailVerificationToken();
    await user.save();

    await sendEmailVerificationEmail(user.email, verificationToken);

    const createdUser = await User.findById(user._id)
        .select("-password");

    if (!createdUser) {
        throw new ApiError(500, "Something went wrong while registering the user");
    }

    return res.status(201).json(
        new ApiResponse(201, createdUser, "Account created. Please verify your email before signing in.")
    );
});

export const loginUser = asyncHandler(async (req, res) => {
    const { email, password, turnstileToken } = req.body;

    await assertHuman(turnstileToken);

    if (!email?.trim() || !password) {
        throw new ApiError(400, "Email and password are required");
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });

    if (!user || !(await user.isPasswordCorrect(password))) {
        throw new ApiError(401, "Invalid email or password");
    }

    // Accounts created before verification was introduced have no flag. Treat
    // those legacy accounts as verified so existing customers are not locked out.
    if (user.isEmailVerified === undefined) {
        user.isEmailVerified = true;
        await user.save({ validateBeforeSave: false });
    }

    if (user.role === "customer" && user.isEmailVerified === false) {
        throw new ApiError(403, "Please verify your email address before signing in");
    }

    const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(user._id);

    const loggedInUser = await User.findById(user._id)
        .select("-password");

    return res
        .status(200)
        .cookie("accessToken", accessToken, getTokenCookieOptions(accessToken))
        .cookie("refreshToken", refreshToken, getTokenCookieOptions(refreshToken))
        .json(
            new ApiResponse(
                200,
                { user: loggedInUser },
                "User logged in successfully"
            )
        );
});

export const logoutUser = asyncHandler(async (req, res) => {
    let userId = req.user?._id;
    const refreshToken = req.cookies?.refreshToken;

    // Logout must still revoke the session when the short-lived access token
    // has already expired.
    if (!userId && refreshToken) {
        try {
            const decodedToken = jwt.verify(
                refreshToken,
                process.env.REFRESH_TOKEN_SECRET
            );
            userId = decodedToken?._id;
        } catch {
            // The cookies are cleared below even when the refresh token is
            // missing or already invalid.
        }
    }

    if (userId) {
        await User.findByIdAndUpdate(
            userId,
            {
                $unset: { refreshToken: 1, refreshTokenHash: 1 },
                $inc: { tokenVersion: 1 },
            },
            { new: true }
        );
    }

    return res
        .status(200)
        .clearCookie("accessToken", getCookieOptions())
        .clearCookie("refreshToken", getCookieOptions())
        .json(new ApiResponse(200, {}, "User logged out successfully"));
});

export const refreshAccessToken = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
        return clearAuthCookies(res)
            .status(401)
            .json(new ApiResponse(401, null, "Invalid or expired refresh token"));
    }

    let decodedToken;
    try {
        decodedToken = jwt.verify(
            refreshToken,
            process.env.REFRESH_TOKEN_SECRET
        );
    } catch {
        return clearAuthCookies(res)
            .status(401)
            .json(new ApiResponse(401, null, "Invalid or expired refresh token"));
    }

    const user = await User.findById(decodedToken?._id).select("+refreshToken +refreshTokenHash");
    if (!user || !refreshTokenMatches(refreshToken, user)) {
        return clearAuthCookies(res)
            .status(401)
            .json(new ApiResponse(401, null, "Invalid or expired refresh token"));
    }

    const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
        await generateAccessAndRefreshTokens(user._id);

    const loggedInUser = await User.findById(user._id)
        .select("-password");

    return res
        .status(200)
        .cookie("accessToken", newAccessToken, getTokenCookieOptions(newAccessToken))
        .cookie("refreshToken", newRefreshToken, getTokenCookieOptions(newRefreshToken))
        .json(
            new ApiResponse(
                200,
                { user: loggedInUser },
                "Session refreshed successfully"
            )
        );
});

export const getCurrentUser = asyncHandler(async (req, res) => {
    return res
        .status(200)
        .json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});

// Part 2
export const changeCurrentPassword = asyncHandler(async (req, res) => {
    const { oldPassword, newPassword } = req.body;

    if (!newPassword) {
        throw new ApiError(400, "New password is required");
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
        throw new ApiError(400, `New password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
    }

    const user = await User.findById(req.user?._id);
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // If user already has a password set, verify old password
    if (user.password) {
        if (!oldPassword) {
            throw new ApiError(400, "Current password is required");
        }
        const isPasswordValid = await user.isPasswordCorrect(oldPassword);
        if (!isPasswordValid) {
            throw new ApiError(400, "Invalid old password");
        }
    }

    user.password = newPassword;
    user.refreshToken = undefined;
    user.refreshTokenHash = undefined;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save({ validateBeforeSave: false }); // Pre-save hook will hash it

    return res
        .status(200)
        .json(new ApiResponse(200, {}, "Password updated successfully"));
});

export const updateAccountDetails = asyncHandler(async (req, res) => {
    const { name, phone } = req.body;

    if (!name) {
        throw new ApiError(400, "Name is required");
    }

    const user = await User.findByIdAndUpdate(
        req.user._id,
        {
            $set: {
                name,
                phone, // Optional
            },
        },
        { new: true, runValidators: true }
    ).select("-password");

    return res
        .status(200)
        .json(new ApiResponse(200, user, "Account details updated successfully"));
});

export const forgotPassword = asyncHandler(async (req, res) => {
    const { email, turnstileToken } = req.body || {};
    const normalizedEmail = String(email ?? "").trim().toLowerCase();
    if (!isEmail(normalizedEmail)) throw new ApiError(400, "Enter a valid email address");
    await assertHuman(turnstileToken);

    const user = await User.findOne({ email: normalizedEmail });
    if (user) {
        const resetToken = user.createPasswordResetToken();
        const { forgotPasswordToken, forgotPasswordExpiry } = user;
        // Only matches when no link was sent in the last few minutes, so an
        // inbox can't be flooded and a link that was just sent keeps working.
        const { modifiedCount } = await User.updateOne(
            { _id: user._id, forgotPasswordExpiry: { $not: { $gt: new Date(forgotPasswordExpiry - RESET_EMAIL_COOLDOWN) } } },
            { $set: { forgotPasswordToken, forgotPasswordExpiry } }
        );
        // Not awaited: the wait would show that the account exists
        if (modifiedCount === 1) sendPasswordResetEmail(user.email, resetToken);
    }

    return res.status(200).json(
        new ApiResponse(200, null, "If an account exists, a password reset email has been sent.")
    );
});

export const verifyEmail = asyncHandler(async (req, res) => {
    const hashedToken = crypto
        .createHash("sha256")
        .update(req.params.token)
        .digest("hex");

    const user = await User.findOne({
        emailVerificationToken: hashedToken,
        emailVerificationExpiry: { $gt: Date.now() },
    });

    if (!user) {
        throw new ApiError(400, "Email verification link is invalid or has expired");
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpiry = undefined;
    await user.save({ validateBeforeSave: false });

    return res.status(200).json(new ApiResponse(200, null, "Email verified successfully"));
});

export const resendVerificationEmail = asyncHandler(async (req, res) => {
    const normalizedEmail = String(req.body.email || "").trim().toLowerCase();

    if (!normalizedEmail) {
        throw new ApiError(400, "Email is required");
    }

    const user = await User.findOne({ email: normalizedEmail, role: "customer" });
    if (user && user.isEmailVerified === false) {
        const verificationToken = user.createEmailVerificationToken();
        await user.save({ validateBeforeSave: false });
        await sendEmailVerificationEmail(user.email, verificationToken);
    }

    return res.status(200).json(new ApiResponse(200, null, "If the account requires verification, a new email has been sent."));
});

export const resetPassword = asyncHandler(async (req, res) => {
    const { resetToken } = req.params;
    const { newPassword } = req.body || {};

    if (!newPassword || typeof newPassword !== "string") {
        throw new ApiError(400, "New password is required");
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
        throw new ApiError(400, `New password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
    }

    // Hash the token from params to compare with the one in DB
    const hashedToken = crypto
        .createHash("sha256")
        .update(resetToken)
        .digest("hex");

    const user = await User.findOne({
        forgotPasswordToken: hashedToken,
        forgotPasswordExpiry: { $gt: Date.now() },
    });

    if (!user) {
        throw new ApiError(400, "Token is invalid or has expired");
    }

    user.password = newPassword;
    // The link was sent to this address, so opening it proves who owns it
    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpiry = undefined;
    user.forgotPasswordToken = undefined;
    user.forgotPasswordExpiry = undefined;
    user.refreshToken = undefined;
    user.refreshTokenHash = undefined;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;

    await user.save({ validateBeforeSave: false });

    return res
        .status(200)
        .json(new ApiResponse(200, {}, "Password reset successfully"));
});


const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const googleLogin = asyncHandler(async (req, res) => {
    const { token } = req.body;

    if (!token) {
        throw new ApiError(400, "Google token is required");
    }

    try {
        // 1. Verify the token securely with Google
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });

        // 2. Extract the user's details from the verified token
        const { email: googleEmail, email_verified: isGoogleEmailVerified, name, picture, sub: googleId } = ticket.getPayload();
        if (!isGoogleEmailVerified) throw new Error("The Google account's email address is not verified");
        const email = googleEmail.toLowerCase();

        // 3. Check if the user already exists in your database
        let user = await User.findOne({ email });

        if (!user) {
            // 4. If they don't exist, create a new account automatically
            user = await User.create({
                name,
                email,
                googleId,
                avatar: picture,
                // If you have email verification in your app, auto-verify them!
                isEmailVerified: true 
            });
        } else if (!user.googleId) {
            // Nobody has proven they own this email yet, so whoever registered
            // it may be someone else. Drop everything they set, or their
            // password would open the real owner's account.
            if (user.isEmailVerified === false) {
                user.name = name;
                user.phone = undefined;
                user.password = undefined;
                user.refreshToken = undefined;
                user.refreshTokenHash = undefined;
                user.emailVerificationToken = undefined;
                user.emailVerificationExpiry = undefined;
                user.forgotPasswordToken = undefined;
                user.forgotPasswordExpiry = undefined;
                user.tokenVersion = (user.tokenVersion ?? 0) + 1;
            }
            // If they signed up manually before, link their Google account now
            user.googleId = googleId;
            if (!user.avatar) user.avatar = picture;
            user.isEmailVerified = true;
            await user.save();
        } else if (user.isEmailVerified === false) {
            // Google has already verified ownership of this email address.
            user.isEmailVerified = true;
            await user.save({ validateBeforeSave: false });
        }

        const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(user._id);

        // Remove sensitive info before sending response
        const loggedInUser = await User.findById(user._id)
            .select("-password");

        return res
            .status(200)
            .cookie("accessToken", accessToken, getTokenCookieOptions(accessToken))
            .cookie("refreshToken", refreshToken, getTokenCookieOptions(refreshToken))
            .json(
                new ApiResponse(
                    200,
                    { user: loggedInUser },
                    "Google Login Successful"
                )
            );

    } catch (error) {
        console.error("Google Auth Error:", error);
        throw new ApiError(401, "Invalid Google token");
    }
});
