import assert from "node:assert/strict";
import test from "node:test";
import { toEndOfDay } from "../src/modules/coupons/coupon.service.js";
import { endOfStoreDay, getDateRangeFilter, isDay, startOfStoreDay, toStoreDay } from "../src/utils/storeDates.js";

const useTimeZone = (t, timeZone) => {
    const saved = process.env.STORE_TIMEZONE;
    process.env.STORE_TIMEZONE = timeZone;
    t.after(() => {
        if (saved === undefined) delete process.env.STORE_TIMEZONE;
        else process.env.STORE_TIMEZONE = saved;
    });
};
const iso = (date) => date.toISOString();
const toRange = (filter) => [filter.$gte, filter.$lt].map((date) => date && iso(date));

test("a day starts and ends at the store's midnight", () => {
    assert.equal(iso(startOfStoreDay("2026-12-25", "Asia/Karachi")), "2026-12-24T19:00:00.000Z");
    assert.equal(iso(endOfStoreDay("2026-12-25", "Asia/Karachi")), "2026-12-25T18:59:59.999Z");
    assert.equal(iso(startOfStoreDay("2026-12-25", "America/New_York")), "2026-12-25T05:00:00.000Z");
    assert.equal(toStoreDay(new Date("2026-12-24T19:00:00Z"), "Asia/Karachi"), "2026-12-25");
    assert.equal(toStoreDay(new Date("2026-12-24T18:59:59Z"), "Asia/Karachi"), "2026-12-24");
});

test("days are right when the clocks change", () => {
    const length = (day, zone) => (endOfStoreDay(day, zone) - startOfStoreDay(day, zone) + 1) / 3600000;
    assert.equal(length("2026-03-29", "Europe/London"), 23);
    assert.equal(length("2026-10-25", "Europe/London"), 25);
    assert.equal(length("2026-10-24", "Europe/London"), 24);
    // Clocks in Cairo go from 23:59 to 01:00, so this day has no midnight
    assert.equal(iso(startOfStoreDay("2026-04-24", "Africa/Cairo")), "2026-04-23T22:00:00.000Z");
    assert.equal(length("2026-04-24", "Africa/Cairo"), 23);
});

test("date filters use the store's days, not the server's", (t) => {
    useTimeZone(t, "Asia/Karachi");
    const now = new Date("2026-12-31T20:00:00Z"); // 1 January 2027, a Friday, in Karachi
    const range = (dateRange, extra) => toRange(getDateRangeFilter({ dateRange, ...extra }, now));
    assert.deepEqual(range("today"), ["2026-12-31T19:00:00.000Z", "2027-01-01T19:00:00.000Z"]);
    assert.deepEqual(range("this_week"), ["2026-12-26T19:00:00.000Z", "2027-01-02T19:00:00.000Z"]);
    assert.deepEqual(range("this_month"), ["2026-12-31T19:00:00.000Z", "2027-01-31T19:00:00.000Z"]);
    assert.deepEqual(range("this_year"), ["2026-12-31T19:00:00.000Z", "2027-12-31T19:00:00.000Z"]);
    assert.deepEqual(range("custom", { dateFrom: "2026-12-01", dateTo: "2026-12-01" }), ["2026-11-30T19:00:00.000Z", "2026-12-01T19:00:00.000Z"]);
    assert.deepEqual(range("custom", { dateTo: "2026-12-01" }), [undefined, "2026-12-01T19:00:00.000Z"]);
    assert.equal(getDateRangeFilter({}, now), null);
    assert.equal(getDateRangeFilter({ dateRange: "custom" }, now), null);
});

test("impossible custom dates are refused", () => {
    for (const day of ["2026-02-30", "2026-13-01", "x", "2026-1-1"]) {
        assert.equal(isDay(day), false);
        assert.throws(() => getDateRangeFilter({ dateRange: "custom", dateFrom: day }), { statusCode: 400 });
    }
    assert.throws(() => getDateRangeFilter({ dateRange: "custom", dateFrom: "2026-02-02", dateTo: "2026-02-01" }), { statusCode: 400 });
});

test("a coupon lasts until the end of its day in the store's time zone", (t) => {
    useTimeZone(t, "America/New_York");
    assert.equal(iso(toEndOfDay("2026-12-25")), "2026-12-26T04:59:59.999Z");
    assert.equal(iso(toEndOfDay("2026-12-25T12:00:00Z")), "2026-12-26T04:59:59.999Z");
    assert.ok(Number.isNaN(toEndOfDay("soon").getTime()));
    assert.ok(Number.isNaN(toEndOfDay(undefined).getTime()));
});
