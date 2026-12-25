// Online payments. A payment only counts once the provider itself confirms it:
// neither the customer's browser nor a webhook is believed on its word. Both
// only cause a lookup, in syncTransaction().
import mongoose from "mongoose";
import { getMarket, getPublicSiteUrl } from "../../../config/store.config.js";
import { sendAdminPaymentAlert } from "../../../services/email.service.js";
import { ApiError } from "../../../utils/ApiError.js";
import { Order } from "../../orders/order.model.js";
import { announceNewOrder, changeOrderStatus } from "../../orders/order.status.js";
import { assertFeatureEnabled, isFeatureEnabled } from "../../settings/settings.service.js";
import { PaymentEvent } from "../models/paymentEvent.model.js";
import { PaymentTransaction } from "../models/paymentTransaction.model.js";
import { getActiveProvider, getPaymentProvider } from "../providers/index.js";
import { createReference, describeProviderError, toMinorUnits } from "../utils/payment.utils.js";

const MINUTE = 60 * 1000;
export const PAYMENT_WINDOW_MS = 60 * MINUTE; // How long after ordering a payment can be started
export const CANCEL_AFTER_MS = 65 * MINUTE; // Leaves time for a payment that is just being started
const SESSION_MS = 70 * MINUTE; // Safepay's checkout link works for an hour, plus time to finish paying
const LOCK_MS = 45 * 1000; // Longer than creating a session can take
const MAX_HISTORY = 50;

// Following up on open payments, in case a webhook never arrives
const RECHECK_MS = 10 * MINUTE; // While the customer can be paying
const LATE_RECHECK_MS = 6 * 60 * MINUTE; // After that, also for cancelled orders
const FOLLOW_UP_MS = 7 * 24 * 60 * MINUTE;
const REPORT_FAILING_MS = 60 * MINUTE; // An outage shorter than this solves itself
const ANNOUNCE_AFTER_MS = 5 * MINUTE;
const ANNOUNCE_UNTIL_MS = 24 * 60 * MINUTE;

// What the payment status may change to. Anything else is refused and flagged.
const TRANSITIONS = {
    created: ["pending"],
    pending: ["paid", "failed"],
    paid: ["refunded"],
    failed: [],
    refunded: []
};

const REFUND_LATE = "The payment arrived after this order was cancelled. Refund it in the provider's dashboard.";
const UNCHECKED = "This payment couldn't be checked with the provider for over an hour. Look it up in the provider's dashboard, and check the payment keys on the server.";
const HELD = "The customer's money is on hold but hasn't been collected. Collect or release it in the provider's dashboard.";

const UNAVAILABLE = "We couldn't reach the payment provider. Please try again in a moment.";

// --- Availability ---

export const isOnlinePaymentAvailable = async () =>
    await isFeatureEnabled("onlinePayments") && Boolean(getActiveProvider(getMarket().currency));

const requireActiveProvider = (name) => {
    const provider = getActiveProvider(getMarket().currency);
    if (!provider) throw new ApiError(503, "Online payment is not available at the moment");
    if (name && name !== provider.name) throw new ApiError(400, "This payment provider is not available");
    return provider;
};

// Checked before an online order is placed, so no stock is held for nothing
export const assertCanPayOnline = async (user) => {
    await assertFeatureEnabled("onlinePayments");
    requireActiveProvider();
    if (!user) throw new ApiError(401, "Please sign in to pay online");
};

// --- Records ---

const log = (transaction, message) =>
    console.log(`Payment ${transaction.reference} (order ${transaction.orderNumber}, ${transaction.provider}): ${message}`);

const move = (transaction, to, source, note) => {
    if (!TRANSITIONS[transaction.status].includes(to)) throw new Error(`A ${transaction.status} payment can't become ${to}`);
    transaction.history.push({ from: transaction.status, to, source, note });
    if (transaction.history.length > MAX_HISTORY) transaction.history.splice(0, transaction.history.length - MAX_HISTORY);
    transaction.status = to;
};

const inTransaction = async (work) => {
    let result;
    await mongoose.connection.transaction(async (session) => {
        result = await work(session);
    });
    return result;
};

// --- Verification ---

// Everything has to match what we asked for, or it isn't this order's payment
const findMismatch = (transaction, payment) => {
    if (!payment.isOurs) return "it belongs to another merchant account or environment";
    if (payment.gatewayId !== transaction.gatewayId) return "the payment id is different";
    if (payment.orderNumber !== transaction.orderNumber) return "the order number is different";
    if (payment.amounts.some(({ currency }) => currency !== transaction.currency)) return "the currency is different";
    if (payment.amounts.some(({ amountMinor }) => amountMinor !== transaction.amountMinor)) return "the amount is different";
    return null;
};

// Decides what a verified answer means. Returns the new status, or a problem
// for the store to look at. The last verified status is kept in that case.
const judge = (transaction, payment) => {
    const mismatch = findMismatch(transaction, payment);
    if (mismatch) return { alert: `The provider's record doesn't match this order: ${mismatch}. The payment was not accepted.` };

    const { outcome, state } = payment;
    if (outcome === "pending" || outcome === transaction.status) {
        // An older answer can arrive late, so an open state never undoes a payment
        return { isClean: outcome === transaction.status || transaction.status === "pending" };
    }
    if (outcome === "review") return { alert: `The provider reports ${state}. Check this payment in the provider's dashboard.` };
    if (!TRANSITIONS[transaction.status].includes(outcome)) {
        return { alert: `The provider reports ${state}, but this payment is already ${transaction.status}. Check it in the provider's dashboard.` };
    }
    return { status: outcome };
};

const applyToOrder = (order, transaction) => {
    order.paymentStatus = transaction.status;
    order.paymentProvider = transaction.provider;
    order.paymentReference = transaction.reference;
    if (transaction.status !== "paid") return;

    order.paidAt = transaction.verifiedAt;
    if (order.status === "Pending") order.status = "Confirmed"; // Ready to be prepared
    if (order.status === "Cancelled") {
        order.paymentAlert = REFUND_LATE;
    }
};

// Notes a check that got no answer. The store is told once if it goes on.
const recordFailedCheck = async (transaction) => {
    const now = new Date();
    const failingSince = transaction.failingSince || now;
    await PaymentTransaction.updateOne({ _id: transaction._id }, { lastCheckedAt: now, failingSince });
    if (transaction.status !== "pending" || now - failingSince < REPORT_FAILING_MS) return;
    const { modifiedCount } = await Order.updateOne({ _id: transaction.order, paymentAlert: "" }, { paymentAlert: UNCHECKED });
    if (modifiedCount) sendAdminPaymentAlert(transaction.orderNumber, UNCHECKED);
};

// Tells the customer and store that an order is paid. The mark is set last, so
// if the server stops halfway, announceMissedPayments() does it again.
const announcePaidOrder = async (order, transactionId) => {
    await announceNewOrder(order);
    await PaymentTransaction.updateOne({ _id: transactionId }, { announcedAt: new Date() });
};

// Asks the provider about a payment and saves the answer. Safe to run at the
// same time from a webhook, the customer's browser and the job: whoever is
// second sees the first one's result, so nothing happens twice.
export const syncTransaction = async (transactionId, source) => {
    const startedAt = new Date();
    const saved = await PaymentTransaction.findById(transactionId).lean();
    const { provider: name, gatewayId } = saved;
    const provider = getPaymentProvider(name);
    if (!provider?.isConfigured()) {
        await recordFailedCheck(saved);
        throw new ApiError(503, "This payment provider is not available");
    }

    let payment;
    try {
        payment = await provider.fetchPayment(gatewayId);
    } catch (error) {
        console.error(`Payment ${gatewayId} could not be checked with ${name}: ${describeProviderError(error)}`);
        await recordFailedCheck(saved);
        throw new ApiError(502, UNAVAILABLE);
    }

    const result = await inTransaction(async (session) => {
        const transaction = await PaymentTransaction.findById(transactionId).session(session);
        const order = await Order.findById(transaction.order).session(session);
        const { status, alert, isClean } = judge(transaction, payment);
        const from = transaction.status;
        const now = new Date();

        // Problems that are solved by now, unless they were found while this check was running
        if (isClean && transaction.alert && transaction.lastCheckedAt < startedAt) {
            transaction.history.push({ from, to: from, source, note: `Solved: ${transaction.alert}` });
            if (order?.paymentAlert === transaction.alert) order.paymentAlert = "";
            transaction.alert = "";
        }
        if ([UNCHECKED, ...(payment.isHeld ? [] : [HELD])].includes(order?.paymentAlert)) order.paymentAlert = "";
        transaction.failingSince = null;
        transaction.lastCheckedAt = now;
        const isNewAlert = Boolean(alert) && alert !== transaction.alert;
        if (alert) {
            transaction.alert = alert;
            if (isNewAlert) transaction.history.push({ from, to: from, source, note: alert });
            if (order) order.paymentAlert = alert;
        } else {
            transaction.gateway.state = payment.state;
            transaction.gateway.isHeld = payment.isHeld;
        }
        if (status) {
            transaction.alert = "";
            if (order) order.paymentAlert = "";
            if (status === "paid") {
                transaction.verifiedAt = now;
                transaction.gateway.chargeId = payment.chargeId;
                transaction.gateway.lastFailure = "";
            }
            move(transaction, status, source, payment.state);
            if (order) applyToOrder(order, transaction);
            else if (status === "paid") transaction.alert = "The order for this payment no longer exists. Refund it in the provider's dashboard.";
        }
        await transaction.save({ session });
        if (order?.isModified()) await order.save({ session });
        return { transaction, order, from, status, isNewAlert };
    });

    const { transaction, order, from, status, isNewAlert } = result;
    if (status) {
        log(transaction, `${from} -> ${status} (${source})`);
        if (status === "paid" && order && order.status !== "Cancelled") {
            announcePaidOrder(order, transaction._id).catch((error) => console.error(`Order ${order.orderNumber} is paid but not announced yet:`, error.message));
        }
    }
    const alert = order?.paymentAlert || transaction.alert;
    if (isNewAlert || (status === "paid" && alert)) {
        log(transaction, `needs attention: ${alert}`);
        sendAdminPaymentAlert(transaction.orderNumber, alert);
    }
    return transaction;
};

// --- Starting a payment ---

const assertPayable = (order) => {
    if (order.paymentMethod !== "ONLINE") throw new ApiError(400, "This order is not paid online");
    if (order.paymentStatus === "paid") throw new ApiError(409, "This order is already paid");
    if (order.status !== "Pending" || order.paymentStatus === "refunded") throw new ApiError(409, "This order can no longer be paid");
    if (Date.now() - order.createdAt > PAYMENT_WINDOW_MS) {
        throw new ApiError(409, "The time to pay for this order has passed. Please place a new order.");
    }
};

const canRetry = (order) => {
    try {
        assertPayable(order);
        return true;
    } catch {
        return false;
    }
};

const findOpenTransaction = (order) => PaymentTransaction.findOne({ order: order._id, status: { $in: ["created", "pending", "paid"] } });

const createTransaction = async (order, provider) => {
    const { currency } = getMarket();
    try {
        return await PaymentTransaction.create({
            order: order._id,
            orderNumber: order.orderNumber,
            user: order.userRef,
            provider: provider.name,
            reference: createReference(),
            amountMinor: toMinorUnits(order.pricing.total, currency), // From our own order, never from the request
            currency,
            history: [{ to: "created", source: "customer" }]
        });
    } catch (error) {
        if (error?.code !== 11000) throw error;
        return findOpenTransaction(order); // Another request was faster
    }
};

// Creates the session at the provider. The lock lets one request at a time do
// it; after a failure the same record is used for the next try.
const openSession = async (transaction, order, provider) => {
    const now = Date.now();
    const locked = await PaymentTransaction.findOneAndUpdate(
        { _id: transaction._id, status: "created", $or: [{ lockedUntil: null }, { lockedUntil: { $lt: new Date(now) } }] },
        { lockedUntil: new Date(now + LOCK_MS) },
        { returnDocument: "after" }
    );
    if (!locked) throw new ApiError(409, "This payment is already being started. Please wait a moment.");

    let gatewayId;
    try {
        gatewayId = await provider.createSession(locked);
    } catch (error) {
        console.error(`Payment session for order ${order.orderNumber} failed at ${provider.name}: ${describeProviderError(error)}`);
        await PaymentTransaction.updateOne({ _id: locked._id }, { lockedUntil: null });
        throw new ApiError(502, UNAVAILABLE);
    }

    return inTransaction(async (session) => {
        const [current, currentOrder] = [
            await PaymentTransaction.findById(locked._id).session(session),
            await Order.findById(order._id).session(session)
        ];
        if (!currentOrder) throw new ApiError(404, "Order not found");
        assertPayable(currentOrder); // It may have been cancelled meanwhile
        current.gatewayId = gatewayId;
        current.lockedUntil = null;
        move(current, "pending", "customer");
        applyToOrder(currentOrder, current);
        await current.save({ session });
        await currentOrder.save({ session });
        return current;
    });
};

export const startPayment = async (user, orderNumber, providerName) => {
    await assertFeatureEnabled("onlinePayments");
    const provider = requireActiveProvider(providerName);
    const order = await Order.findOne({ orderNumber, userRef: user._id });
    if (!order) throw new ApiError(404, "Order not found"); // Also for someone else's order
    assertPayable(order);

    let transaction = await findOpenTransaction(order);
    if (transaction?.status === "pending") {
        // It may have been paid in another tab
        transaction = await syncTransaction(transaction._id, "customer");
        if (transaction.status === "paid") throw new ApiError(409, "This order is already paid");
        if (transaction.alert) throw new ApiError(409, "This payment needs to be checked by the store. Please contact us.");
        if (transaction.status !== "pending") transaction = null; // It expired, so start a new one
    }
    transaction ??= await createTransaction(order, provider);
    if (transaction?.status === "created") {
        transaction = await openSession(transaction, order, provider);
        log(transaction, "created -> pending (customer)");
    }
    if (transaction?.status !== "pending" || transaction.provider !== provider.name) {
        throw new ApiError(409, "This payment can't be started right now. Please wait a moment.");
    }

    // The job doesn't cancel the order while this link works
    await PaymentTransaction.updateOne({ _id: transaction._id }, { sessionExpiresAt: new Date(Date.now() + SESSION_MS) });
    const returnUrl = `${getPublicSiteUrl()}/payment/return/${encodeURIComponent(order.orderNumber)}`;
    let checkoutUrl;
    try {
        checkoutUrl = await provider.createCheckoutUrl({
            gatewayId: transaction.gatewayId, orderNumber: order.orderNumber, returnUrl, cancelUrl: `${returnUrl}?cancelled=1`
        });
    } catch (error) {
        console.error(`Checkout link for order ${order.orderNumber} failed at ${provider.name}: ${describeProviderError(error)}`);
        throw new ApiError(502, UNAVAILABLE);
    }
    return { checkoutUrl, reference: transaction.reference, status: transaction.status };
};

// --- Checking a payment ---

export const checkPayment = async (user, orderNumber) => {
    const filter = { orderNumber, ...(user.role !== "admin" && { userRef: user._id }) };
    if (!(await Order.exists(filter))) throw new ApiError(404, "Order not found");

    let transaction = await PaymentTransaction.findOne({ orderNumber }).sort({ createdAt: -1 });
    // Payments that were already started can still be checked after the feature is switched off
    if (!transaction) await assertFeatureEnabled("onlinePayments");
    // Admins can also look for refunds and disputes the webhooks didn't report
    const isAdmin = user.role === "admin";
    if (transaction?.status === "pending" || (isAdmin && transaction?.status === "paid")) {
        transaction = await syncTransaction(transaction._id, isAdmin ? "admin" : "customer");
    }

    const order = await Order.findOne(filter);
    if (!order) throw new ApiError(404, "Order not found");
    if (order.paymentMethod !== "ONLINE") throw new ApiError(400, "This order is not paid online");
    return {
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        paymentStatus: order.paymentStatus,
        total: order.pricing.total,
        paidAt: order.paidAt,
        lastTryDeclined: order.paymentStatus === "pending" && Boolean(transaction?.gateway.lastFailure),
        needsReview: order.paymentStatus !== "paid" && Boolean(transaction?.alert),
        canRetry: canRetry(order) && !transaction?.alert
    };
};

// --- Webhooks ---

// Counts a repeated event instead of saving it twice. Null if it was handled before.
const recordEvent = async (provider, event) => {
    const key = { provider: provider.name, eventId: event.id };
    try {
        return await PaymentEvent.create({ ...key, type: event.type, gatewayId: event.gatewayId });
    } catch (error) {
        if (error?.code !== 11000) throw error;
        // One that failed, or was cut off, is handled again
        return PaymentEvent.findOneAndUpdate({ ...key, status: { $in: ["received", "failed"] } }, { $inc: { attempts: 1 } }, { returnDocument: "after" });
    }
};

export const handleWebhook = async (providerName, rawBody, headers) => {
    const provider = getPaymentProvider(providerName);
    if (!provider) throw new ApiError(404, "Unknown payment provider");
    if (!provider.isConfigured()) throw new ApiError(503, "This payment provider is not available");
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) throw new ApiError(400, "The webhook has no content");
    if (!provider.isSignatureValid(rawBody, headers)) throw new ApiError(401, "Invalid webhook signature");

    let event;
    try {
        event = provider.parseEvent(JSON.parse(rawBody.toString("utf8")));
    } catch {
        event = null;
    }
    if (!event) throw new ApiError(400, "The webhook could not be read");

    const transaction = event.gatewayId && await PaymentTransaction.findOne({ provider: provider.name, gatewayId: event.gatewayId });
    // Money for payments that were already started is still recorded after the feature is switched off
    if (!transaction) await assertFeatureEnabled("onlinePayments");

    const record = await recordEvent(provider, event);
    if (!record) return "Already processed";
    const finish = (status) => PaymentEvent.updateOne({ _id: record._id }, { status });

    if (!transaction) {
        await finish("ignored"); // The merchant account may have other uses
        return "Ignored";
    }
    try {
        const { status } = await syncTransaction(transaction._id, `webhook ${event.type}`);
        if (event.isSuccess && status === "pending") {
            // The provider's record isn't up to date yet, so the job looks again at its next run
            await PaymentTransaction.updateOne({ _id: transaction._id }, { lastCheckedAt: null });
        }
        // After a declined card the session stays open for another try
        if (event.failure) {
            await PaymentTransaction.updateOne({ _id: transaction._id, status: "pending" }, { "gateway.lastFailure": event.failure });
        }
        await PaymentTransaction.updateOne({ _id: transaction._id }, { webhookStatus: "processed", webhookAt: new Date() });
        await finish("processed");
    } catch (error) {
        await PaymentTransaction.updateOne({ _id: transaction._id }, { webhookStatus: "failed", webhookAt: new Date() });
        await finish("failed");
        throw error; // An error answer makes the provider send it again
    }
    return "Processed";
};

// --- Orders that were never paid ---

const cancelIfUnpaid = async (order) => {
    const transaction = await findOpenTransaction(order);
    if (transaction?.sessionExpiresAt > new Date() || transaction?.lockedUntil > new Date()) return false;
    if (transaction?.alert) return false; // The store has to decide
    if (transaction?.status === "pending") {
        // Never cancelled on a guess: if the provider can't be reached, this throws
        const { status, alert, gateway } = await syncTransaction(transaction._id, "job");
        if (status === "paid" || alert) return false;
        if (gateway.isHeld) {
            const { modifiedCount } = await Order.updateOne({ _id: order._id, paymentAlert: "" }, { paymentAlert: HELD });
            if (modifiedCount) sendAdminPaymentAlert(order.orderNumber, HELD);
            return false;
        }
    }
    await changeOrderStatus(order._id, "Cancelled", (current) => {
        if (current.paymentStatus === "paid" || current.status !== "Pending") throw new ApiError(409, "This order has changed");
    });
    return true;
};

// Online orders hold stock while the customer pays. Those left unpaid are
// cancelled, which puts the stock back.
export const cancelUnpaidOrders = async (now = new Date()) => {
    const orders = await Order.find({
        paymentMethod: "ONLINE",
        status: "Pending",
        createdAt: { $lt: new Date(now - CANCEL_AFTER_MS) },
        paymentAlert: { $in: ["", null] } // The store has to decide about the others
    }).select("orderNumber").sort({ createdAt: 1 }).limit(100).lean();

    let cancelled = 0;
    for (const order of orders) {
        try {
            if (await cancelIfUnpaid(order)) cancelled += 1;
        } catch (error) {
            console.error(`Unpaid order ${order.orderNumber} was not cancelled: ${error.message}`);
        }
    }
    return cancelled;
};

// --- Following up ---

// Asks about payments that are still open, so that none depends on a webhook
// or on the customer coming back. This includes payments for orders that were
// cancelled: money can still arrive for those and has to be refunded.
export const followUpPayments = async (now = Date.now()) => {
    const ago = (time) => new Date(now - time);
    const transactions = await PaymentTransaction.find({
        status: "pending",
        createdAt: { $gt: ago(FOLLOW_UP_MS) },
        $or: [
            { lastCheckedAt: null },
            { lastCheckedAt: { $lt: ago(RECHECK_MS) }, sessionExpiresAt: { $gt: ago(RECHECK_MS) } },
            { lastCheckedAt: { $lt: ago(LATE_RECHECK_MS) } }
        ]
    }).select("_id").sort({ lastCheckedAt: 1 }).limit(50).lean();
    // One that fails is logged there, and is tried again later
    for (const { _id } of transactions) await syncTransaction(_id, "job").catch(() => {});
};

// Paid orders whose messages were lost because the server stopped at that
// moment. Taking the mark first lets only one server do it.
export const announceMissedPayments = async (now = Date.now()) => {
    const missed = { status: "paid", announcedAt: null, verifiedAt: { $lt: new Date(now - ANNOUNCE_AFTER_MS), $gt: new Date(now - ANNOUNCE_UNTIL_MS) } };
    for (const { _id } of await PaymentTransaction.find(missed).select("_id").limit(50).lean()) {
        const transaction = await PaymentTransaction.findOneAndUpdate({ ...missed, _id }, { announcedAt: new Date() });
        const order = transaction && await Order.findById(transaction.order);
        if (order && order.status !== "Cancelled" && order.paymentStatus === "paid") await announceNewOrder(order);
    }
};
