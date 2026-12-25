import { formatMoney } from "./money.js";

export const escapeHtml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const PAYMENT_LABELS = { COD: "cash on delivery", BANK_TRANSFER: "bank transfer", ONLINE: "paid online" };

export const getOrderConfirmationTemplate = (order, storeName) => `
  <div style="font-family: Arial, sans-serif; max-w-xl mx-auto; color: #333;">
    <h2 style="color: #111;">Order Confirmation</h2>
    <p>Hi ${escapeHtml(order.customerInfo.name)},</p>
    <p>Thank you for shopping with ${escapeHtml(storeName)}. Your order <strong>#${escapeHtml(order.orderNumber)}</strong> has been received successfully.</p>
    
    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
      <tr style="background-color: #f3f4f6; text-align: left;">
        <th style="padding: 10px; border: 1px solid #e5e7eb;">Item</th>
        <th style="padding: 10px; border: 1px solid #e5e7eb;">Qty</th>
        <th style="padding: 10px; border: 1px solid #e5e7eb;">Price</th>
      </tr>
      ${order.items.map(item => `
        <tr>
          <td style="padding: 10px; border: 1px solid #e5e7eb;">
            ${escapeHtml(item.name)} <br>
            <small style="color: #6b7280;">${escapeHtml(item.color)} | Size: ${escapeHtml(item.size)}</small>
          </td>
          <td style="padding: 10px; border: 1px solid #e5e7eb;">${item.quantity}</td>
          <td style="padding: 10px; border: 1px solid #e5e7eb;">${item.isGift ? "Free gift" : formatMoney(item.unitPrice)}</td>
        </tr>
      `).join('')}
    </table>
    
    <p><strong>Subtotal:</strong> ${formatMoney(order.pricing.subtotal)}</p>
    ${order.pricing.discount > 0 ? `<p><strong>Discount:</strong> ${formatMoney(-order.pricing.discount)}</p>` : ""}
    <p><strong>Shipping:</strong> ${formatMoney(order.pricing.shippingCost)}</p>
    <p><strong>Total:</strong> ${formatMoney(order.pricing.total)} (${escapeHtml(PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod)})</p>
    
    <p>We will notify you once your order has been shipped.</p>
  </div>
`;

export const getOrderStatusUpdateTemplate = (order) => `
  <div style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #111;">Order Status Update</h2>
    <p>Hi ${escapeHtml(order.customerInfo.name)},</p>
    <p>The status of your order <strong>#${escapeHtml(order.orderNumber)}</strong> has been updated to: <strong style="color: #d97706;">${escapeHtml(order.status)}</strong>.</p>
    <p>If you have any questions, feel free to reply to this email.</p>
  </div>
`;

export const getBackInStockTemplate = (product, { color, size }, productUrl, storeName) => `
  <div style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #111;">${escapeHtml(product.name)} is back in stock</h2>
    <p>You asked us to tell you when ${escapeHtml(product.name)} (${escapeHtml(color)}, ${escapeHtml(size)}) was available again. It is now, while stock lasts.</p>
    <a href="${escapeHtml(productUrl)}" style="display: inline-block; padding: 10px 20px; background-color: #111; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 10px;">View product</a>
    <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">${escapeHtml(storeName)} sent this one-time email because you requested it. You won't get any more about this item unless you ask again.</p>
  </div>
`;

export const getCartRecoveryTemplate = (items, recoveryUrl, unsubscribeUrl, storeName) => `
  <div style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #111;">Your cart is still here</h2>
    <p>You started an order at ${escapeHtml(storeName)} but didn't finish it. These items were in your cart:</p>
    <ul style="padding-left: 20px; line-height: 1.7;">
      ${items.map((item) => `<li>${item.quantity} x ${escapeHtml(item.name)} <span style="color: #6b7280;">(${escapeHtml(item.color)}, ${escapeHtml(item.size)})</span></li>`).join("")}
    </ul>
    <a href="${escapeHtml(recoveryUrl)}" style="display: inline-block; padding: 10px 20px; background-color: #111; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 10px;">Return to checkout</a>
    <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">${escapeHtml(storeName)} sent this one reminder because this email address was entered at checkout. If that wasn't you, you can ignore it. <a href="${escapeHtml(unsubscribeUrl)}" style="color: #6b7280;">Stop cart reminders</a></p>
  </div>
`;

export const getPasswordResetTemplate = (resetUrl, storeName) => `
  <div style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #111;">Password Reset Request</h2>
    <p>You recently requested to reset your password for your ${escapeHtml(storeName)} account.</p>
    <p>Click the button below to reset it. This link will expire in 15 minutes.</p>
    <a href="${escapeHtml(resetUrl)}" style="display: inline-block; padding: 10px 20px; background-color: #111; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 10px;">Reset Password</a>
    <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">If you did not request a password reset, please ignore this email.</p>
  </div>
`;

export const getEmailVerificationTemplate = (verificationUrl, storeName) => `
  <div style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #111;">Verify your ${escapeHtml(storeName)} email address</h2>
    <p>Thanks for creating your ${escapeHtml(storeName)} account.</p>
    <p>Please verify your email address by clicking the button below. This link will expire in 24 hours.</p>
    <a href="${escapeHtml(verificationUrl)}" style="display: inline-block; padding: 10px 20px; background-color: #111; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 10px;">Verify email</a>
    <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">If you did not create this account, you can ignore this email.</p>
  </div>
`;
