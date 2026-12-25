import { Resend } from "resend";
import { maskEmails } from "../utils/maskEmail.js";
import { formatMoney } from "../utils/money.js";
import { getSenderAddress, getStoreDefaults } from "../config/store.config.js";
import { getStoreSettings } from "../modules/settings/settings.service.js";
import {
    escapeHtml,
    getOrderConfirmationTemplate,
    getOrderStatusUpdateTemplate,
    getPasswordResetTemplate,
    getEmailVerificationTemplate,
    getBackInStockTemplate,
    getCartRecoveryTemplate
} from "../utils/emailTemplates.js";

let resend;
const getResend = () => (resend ??= new Resend(process.env.RESEND_API_KEY));

// Email must still go out if settings cannot be read.
const getEmailBranding = () => getStoreSettings().catch(() => getStoreDefaults());

const formatSender = (storeName) => {
    const address = getSenderAddress();
    return address.includes("<") ? address : `"${storeName.replace(/["\\\r\n]/g, "")}" <${address}>`;
};

// `compose` receives the store branding and returns { subject, html },
// and { headers } if needed.
// Resolves to whether the email was accepted for delivery.
const sendEmail = async (to, compose) => {
    if (process.env.EMAIL_TEST_MODE === "true") return true;

    try {
        const { storeName, supportEmail } = await getEmailBranding();
        const { data, error } = await getResend().emails.send({
            from: formatSender(storeName),
            to,
            ...(supportEmail ? { replyTo: supportEmail } : {}),
            ...compose(storeName),
        });

        if (error) {
            console.error(`Email sending failed to ${maskEmails(to)}:`, maskEmails(error.message));
            return false;
        }

        console.log(`Email sent successfully to ${maskEmails(to)} (ID: ${data?.id})`);
        return true;
    } catch (error) {
        console.error(`Email sending failed to ${maskEmails(to)}:`, maskEmails(error.message));
        // We do NOT throw the error to prevent breaking the main transaction flow
        return false;
    }
};

export const sendOrderConfirmationEmail = async (order) => {
    await sendEmail(order.customerInfo.email, (storeName) => ({
        subject: `Order Confirmation - #${order.orderNumber}`,
        html: getOrderConfirmationTemplate(order, storeName)
    }));
};

export const sendAdminNewOrderNotification = async (order) => {
    const adminEmail = process.env.ADMIN_EMAIL;
    if (!adminEmail) {
        console.warn("ADMIN_EMAIL is not set; skipping the new-order notification.");
        return;
    }
    await sendEmail(adminEmail, () => ({
        subject: `New Order Received - #${order.orderNumber}`,
        html: `<p>A new order (#${escapeHtml(order.orderNumber)}) has been placed by ${escapeHtml(order.customerInfo.name)} for ${formatMoney(order.pricing.total)}.</p>`
    }));
};

export const sendAdminPaymentAlert = async (orderNumber, message) => {
    const adminEmail = process.env.ADMIN_EMAIL;
    if (!adminEmail) return;
    await sendEmail(adminEmail, () => ({
        subject: `Check the payment for order #${orderNumber}`,
        html: `<p>${escapeHtml(message)}</p>`
    }));
};

export const sendOrderStatusEmail = async (order) => {
    await sendEmail(order.customerInfo.email, () => ({
        subject: `Update on Order #${order.orderNumber}`,
        html: getOrderStatusUpdateTemplate(order)
    }));
};

export const sendBackInStockEmail = (email, product, option) => {
    const productUrl = `${process.env.CLIENT_URL}/products/${product._id}`;
    return sendEmail(email, (storeName) => ({
        subject: `${product.name} is back in stock`,
        html: getBackInStockTemplate(product, option, productUrl, storeName)
    }));
};

export const sendCartRecoveryEmail = (email, items, recoveryToken) => {
    const recoveryUrl = `${process.env.CLIENT_URL}/recover-cart/${recoveryToken}`;
    const unsubscribeUrl = `${process.env.CLIENT_URL}/unsubscribe/${recoveryToken}`;
    return sendEmail(email, (storeName) => ({
        subject: `You left something in your cart at ${storeName}`,
        html: getCartRecoveryTemplate(items, recoveryUrl, unsubscribeUrl, storeName),
        headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` }
    }));
};

export const sendPasswordResetEmail = async (email, resetToken) => {
    const resetUrl = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;
    await sendEmail(email, (storeName) => ({
        subject: "Password Reset Request",
        html: getPasswordResetTemplate(resetUrl, storeName)
    }));
};

export const sendEmailVerificationEmail = async (email, verificationToken) => {
    const verificationUrl = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;
    await sendEmail(email, (storeName) => ({
        subject: `Verify your ${storeName} email address`,
        html: getEmailVerificationTemplate(verificationUrl, storeName)
    }));
};
