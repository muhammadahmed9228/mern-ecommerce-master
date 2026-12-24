import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

export const WISHLIST_LIMIT = 100;

const userSchema = new Schema(
    {
        name: {
            type: String,
            required: [true, "Name is required"],
            trim: true,
        },
        email: {
            type: String,
            required: [true, "Email is required"],
            unique: true,
            lowercase: true,
            trim: true,
        },
        password: {
            type: String,
            // NEW: Password is only required if the user is NOT using Google Auth
            required: [
                function () {
                    return !this.googleId;
                },
                "Password is required"
            ],
            minlength: [8, "Password must be at least 8 characters long"],
        },
        // NEW: Google Auth Fields
        googleId: {
            type: String,
            default: null,
        },
        avatar: {
            type: String,
            default: null,
        },
        phone: {
            type: String,
            trim: true,
        },
        role: {
            type: String,
            enum: ["customer", "admin"],
            default: "customer",
        },
        isEmailVerified: {
            type: Boolean,
            default: false,
        },
        // Tokens are never selected by default, to keep them out of responses
        emailVerificationToken: { type: String, select: false },
        emailVerificationExpiry: { type: Date, select: false },
        tokenVersion: {
            type: Number,
            default: 0,
            min: 0,
        },
        refreshToken: {
            type: String,
            select: false,
        },
        // Store only a one-way digest of the refresh token. The legacy
        // refreshToken field is retained temporarily for existing sessions.
        refreshTokenHash: {
            type: String,
            select: false,
        },
        // Not selected by default, to keep it out of auth and admin responses
        wishlist: {
            type: [{ type: Schema.Types.ObjectId, ref: "Product" }],
            select: false,
        },
        forgotPasswordToken: { type: String, select: false },
        forgotPasswordExpiry: { type: Date, select: false },
    },
    {
        timestamps: true,
    }
);

userSchema.pre("save", async function () {
    // UPDATED: If password is not modified or doesn't exist (Google auth), skip hashing
    if (!this.isModified("password") || !this.password) return ;
    this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password) {
    if (!this.password || !password) return false;
    return await bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = function () {
    return jwt.sign(
        {
            _id: this._id,
            email: this.email,
            role: this.role,
            tokenVersion: this.tokenVersion ?? 0,
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY,
        }
    );
};

userSchema.methods.generateRefreshToken = function () {
    return jwt.sign(
        {
            _id: this._id,
        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: process.env.REFRESH_TOKEN_EXPIRY,
        }
    );
};

userSchema.methods.createPasswordResetToken = function () {
    // Generate a random token
    const resetToken = crypto.randomBytes(20).toString("hex");

    // Hash the token to save in the database for security
    this.forgotPasswordToken = crypto
        .createHash("sha256")
        .update(resetToken)
        .digest("hex");

    // Set expiry time to 15 minutes
    this.forgotPasswordExpiry = Date.now() + 15 * 60 * 1000;

    return resetToken; // Return unhashed token to send via email
};

userSchema.methods.createEmailVerificationToken = function () {
    const verificationToken = crypto.randomBytes(32).toString("hex");

    this.emailVerificationToken = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");
    this.emailVerificationExpiry = Date.now() + 24 * 60 * 60 * 1000;

    return verificationToken;
};

userSchema.index({ role: 1 }); // Customer list and count

export const User = mongoose.model("User", userSchema);
