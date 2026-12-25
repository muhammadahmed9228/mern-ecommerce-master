// Replaces an admin's password and signs out every device: npm run admin:password
// For another admin than ADMIN_EMAIL: npm run admin:password -- someone@example.com
import "dotenv/config";
import mongoose from "mongoose";
import readline from "node:readline";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import connectDB from "../src/config/db.js";
import { Session } from "../src/modules/auth/session.model.js";
import { endAllSessions } from "../src/modules/auth/session.service.js";
import { User } from "../src/modules/auth/user.model.js";

export const MIN_ADMIN_PASSWORD_LENGTH = 12;
const BCRYPT_MAX_BYTES = 72; // bcrypt ignores the rest

const findAdmin = async (email) => {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail) throw new Error("Set ADMIN_EMAIL in backend/.env, or add the admin's email address to the command.");
    const user = await User.findOne({ email: normalizedEmail });
    if (user?.role !== "admin") throw new Error(`There is no admin with the address ${normalizedEmail}.`);
    return user;
};

const assertAcceptable = async (user, password) => {
    if (typeof password !== "string" || password.length < MIN_ADMIN_PASSWORD_LENGTH) {
        throw new Error(`Use at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`);
    }
    if (Buffer.byteLength(password) > BCRYPT_MAX_BYTES) throw new Error(`Use at most ${BCRYPT_MAX_BYTES} characters.`);
    if (password === process.env.ADMIN_PASSWORD || await user.isPasswordCorrect(password)) {
        throw new Error("This is the current password, or the one in backend/.env. Choose a new one.");
    }
};

export const changeAdminPassword = async (email, password) => {
    const user = await findAdmin(email);
    await assertAcceptable(user, password);

    user.password = password; // Hashed by the model
    user.forgotPasswordToken = undefined;
    user.forgotPasswordExpiry = undefined;
    user.refreshToken = undefined;
    user.refreshTokenHash = undefined;
    // Ends every session by itself, even if deleting them fails
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save({ validateBeforeSave: false });
    await endAllSessions(user._id);

    const [saved, sessions] = await Promise.all([User.findById(user._id), Session.countDocuments({ user: user._id })]);
    if (!await saved.isPasswordCorrect(password) || saved.tokenVersion !== user.tokenVersion || sessions) {
        throw new Error("The change could not be confirmed. Run this command again.");
    }
};

// Typed text is never shown, and never taken from the command itself, which shells keep in their history
const askHidden = (question) => new Promise((resolve, reject) => {
    const silent = new Writable({ write: (chunk, encoding, done) => done() });
    const prompt = readline.createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
    prompt.on("close", () => {
        process.stdout.write("\n");
        reject(new Error("Cancelled, nothing was changed.")); // Has no effect after an answer
    });
    process.stdout.write(question);
    prompt.question("", (answer) => {
        resolve(answer);
        prompt.close();
    });
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        if (!process.stdin.isTTY) throw new Error("Run this in a terminal, so that the password can be typed in.");
        await connectDB();
        const { email } = await findAdmin(process.argv[2] ?? process.env.ADMIN_EMAIL);
        console.log(`New password for ${email}, at least ${MIN_ADMIN_PASSWORD_LENGTH} characters. It stays hidden while you type.`);
        const password = await askHidden("New password: ");
        if (await askHidden("Repeat it: ") !== password) throw new Error("The two passwords differ, nothing was changed.");
        await changeAdminPassword(email, password);
        console.log("Password changed. Every device was signed out, and earlier reset links no longer work.");
    } catch (error) {
        console.error("Not completed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
