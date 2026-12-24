import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { hashRefreshToken, refreshTokenMatches } from "./auth.security.js";
import { Session } from "./session.model.js";
import { User } from "./user.model.js";

const MAX_SESSIONS = 10; // Per account; signing in on another device ends the oldest
// Tabs share their cookies, so two can send the same refresh token at once. The
// one that comes second gets the same new token, as does a retry after a lost answer.
export const ROTATION_GRACE = 60 * 1000;

// The same session, generation and time always give the same token
const createRefreshToken = ({ _id, user, generation, rotatedAt }) => jwt.sign(
    { _id: user, sid: _id, generation, iat: Math.floor(rotatedAt / 1000) },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRY }
);

const getExpiry = (refreshToken) => new Date(jwt.decode(refreshToken).exp * 1000);

const toTokens = (user, session) => ({
    accessToken: user.generateAccessToken(session._id),
    refreshToken: createRefreshToken(session)
});

const verify = (token, secret) => {
    try {
        return jwt.verify(token, secret);
    } catch {
        return null;
    }
};

const openSession = async (user, id) => {
    const session = { _id: id, user: user._id, generation: 0, rotatedAt: new Date() };
    // An upsert, because two tabs can bring the same old token (see adoptOldToken)
    return Session.findOneAndUpdate(
        { _id: id },
        { $setOnInsert: { ...session, tokenVersion: user.tokenVersion ?? 0, expiresAt: getExpiry(createRefreshToken(session)) } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: false }
    );
};

export const startSession = async (user) => {
    const session = await openSession(user, crypto.randomUUID());
    const surplus = await Session.find({ user: user._id }).sort({ rotatedAt: -1 }).skip(MAX_SESSIONS).select("_id").lean();
    if (surplus.length) await Session.deleteMany({ _id: { $in: surplus.map(({ _id }) => _id) } });
    return toTokens(user, session);
};

// Tokens from before sessions existed are swapped once, so nobody is signed out
const adoptOldToken = async (user, token) => {
    const id = hashRefreshToken(token);
    if (refreshTokenMatches(token, user)) {
        const session = await openSession(user, id);
        await User.updateOne({ _id: user._id }, { $unset: { refreshToken: 1, refreshTokenHash: 1 } });
        return session;
    }
    return Session.findOne({ _id: id, generation: 0, rotatedAt: { $gte: new Date(Date.now() - ROTATION_GRACE) } });
};

const rotate = async ({ sid, generation }) => {
    const rotatedAt = new Date();
    const session = await Session.findById(sid);
    if (!session) return null;

    if (session.generation === generation) {
        const next = { _id: sid, user: session.user, generation: generation + 1, rotatedAt };
        const rotated = await Session.findOneAndUpdate(
            { _id: sid, generation },
            { $set: { generation: next.generation, rotatedAt, expiresAt: getExpiry(createRefreshToken(next)) } },
            { returnDocument: "after" }
        );
        if (rotated) return rotated;
    }
    // Someone else used this token first
    const current = await Session.findById(sid);
    if (!current) return null;
    if (current.generation === generation + 1 && rotatedAt - current.rotatedAt < ROTATION_GRACE) return current;
    // An old token coming back means that a copy of it is in use
    await Session.deleteOne({ _id: sid });
    return null;
};

// Returns { user, accessToken, refreshToken }, or null if the token is no longer valid
export const refreshSession = async (token) => {
    const payload = verify(token, process.env.REFRESH_TOKEN_SECRET);
    if (!payload) return null;
    const user = await User.findById(payload._id).select("-password +refreshToken +refreshTokenHash");
    if (!user) return null;

    const session = payload.sid ? await rotate(payload) : await adoptOldToken(user, token);
    if (!session || String(session.user) !== String(user._id) || session.tokenVersion !== (user.tokenVersion ?? 0)) return null;
    return { user, ...toTokens(user, session) };
};

// Signs out this browser only
export const endSession = async ({ refreshToken, accessToken }) => {
    const payload = (refreshToken && verify(refreshToken, process.env.REFRESH_TOKEN_SECRET)) ||
        (accessToken && verify(accessToken, process.env.ACCESS_TOKEN_SECRET));
    if (!payload) return;
    if (payload.sid) await Session.deleteOne({ _id: payload.sid, user: payload._id });
    // Tokens from before sessions existed can only be ended together
    else await User.updateOne({ _id: payload._id }, { $unset: { refreshToken: 1, refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } });
};

// Call together with raising the user's tokenVersion, which ends the access tokens
export const endAllSessions = (userId) => Session.deleteMany({ user: userId });

// The user an access token belongs to, or null if it isn't valid any more
export const authenticate = async (token) => {
    const payload = token && verify(token, process.env.ACCESS_TOKEN_SECRET);
    if (!payload) return null;
    const [user, session] = await Promise.all([
        User.findById(payload._id).select("-password"),
        payload.sid ? Session.exists({ _id: payload.sid }) : true
    ]);
    return user && session && payload.tokenVersion === user.tokenVersion ? user : null;
};
