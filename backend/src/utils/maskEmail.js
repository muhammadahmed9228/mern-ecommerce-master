// "Sent to sam@example.com" becomes "Sent to s***@example.com", for the logs
export const maskEmails = (text) => String(text ?? "").replace(/([^\s@<>"'(),:;])[^\s@<>"'(),:;]*@/g, "$1***@");
