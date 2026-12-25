// A pretend courier for trying out bookings. Never available in production,
// where customers would be told about parcels that don't exist.
import crypto from "node:crypto";

const STAGES = [
    { courierStatus: "Booked", status: null },
    { courierStatus: "Out For Delivery", status: "Out for Delivery" },
    { courierStatus: "Delivered", status: "Delivered" }
];

const createPdf = (text) => {
    const content = `BT /F1 18 Tf 40 340 Td (${text.replace(/[^\w .-]/g, "")}) Tj ET`;
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 400] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = objects.map((object, index) => {
        const offset = pdf.length;
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
        return offset;
    });
    const start = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
    return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
};

export const mockProvider = {
    name: "mock",
    label: "Test Courier",
    isConfigured: () => process.env.NODE_ENV !== "production",
    getCities: async () => ["Faisalabad", "Islamabad", "Karachi", "Lahore", "Multan", "Peshawar", "Quetta", "Rawalpindi"],
    createShipment: async () => ({ trackingNumber: `TEST-${crypto.randomBytes(5).toString("hex").toUpperCase()}`, courierStatus: "Booked" }),
    findShipment: async () => null,
    getLabel: async (trackingNumber) => createPdf(`Test airway bill ${trackingNumber}`),
    // Each check moves the parcel one step further
    track: async (trackingNumber, lastStatus) => STAGES[Math.min(STAGES.findIndex(({ courierStatus }) => courierStatus === lastStatus) + 1, STAGES.length - 1)]
};
