// `isUncertain`: the courier may have carried out the request, so repeating it
// could book a second shipment.
export class CourierError extends Error {
    constructor(message, { isUncertain = false } = {}) {
        super(message);
        this.isUncertain = isUncertain;
    }
}
