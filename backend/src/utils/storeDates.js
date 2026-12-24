// Calendar days ("2026-01-31") in the store's time zone, whatever the server's
// own time zone is. Analytics groups orders by the same days.
import { getStoreTimeZone } from "../config/store.config.js";
import { ApiError } from "./ApiError.js";

const DAY = 24 * 60 * 60 * 1000;

const toUtcTime = (day) => Date.parse(`${day}T00:00:00Z`);

export const isDay = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtcTime(value)) && new Date(toUtcTime(value)).toISOString().startsWith(value);

export const addDays = (day, count) => new Date(toUtcTime(day) + count * DAY).toISOString().slice(0, 10);

const getParts = (date, timeZone) => Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
        timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).formatToParts(date).map(({ type, value }) => [type, value])
);

export const toStoreDay = (date, timeZone = getStoreTimeZone()) => {
    const { year, month, day } = getParts(date, timeZone);
    return `${year}-${month}-${day}`;
};

const getOffset = (time, timeZone) => {
    const { year, month, day, hour, minute, second } = getParts(time, timeZone);
    return Date.UTC(year, month - 1, day, hour, minute, second) - time;
};

// The first moment of the day. The clocks may change around it, so both the
// offset before and after are tried; some zones even skip midnight.
export const startOfStoreDay = (day, timeZone = getStoreTimeZone()) => {
    const midnight = toUtcTime(day);
    const times = [midnight - DAY, midnight + DAY].map((time) => midnight - getOffset(time, timeZone));
    return new Date(Math.min(...times.filter((time) => toStoreDay(time, timeZone) === day)));
};

export const endOfStoreDay = (day, timeZone) => new Date(startOfStoreDay(addDays(day, 1), timeZone) - 1);

// The createdAt condition for the date filters in the admin panel, or null
export const getDateRangeFilter = ({ dateRange, dateFrom, dateTo }, now = new Date()) => {
    const today = toStoreDay(now);
    const [year, month] = today.split("-").map(Number);
    const firstOfMonth = (yearNumber, monthIndex) => new Date(Date.UTC(yearNumber, monthIndex, 1)).toISOString().slice(0, 10);

    let start = null; // First day
    let end = null; // The day after the last one
    if (dateRange === "today") {
        [start, end] = [today, addDays(today, 1)];
    } else if (dateRange === "this_week") { // Starts on Sunday
        start = addDays(today, -new Date(toUtcTime(today)).getUTCDay());
        end = addDays(start, 7);
    } else if (dateRange === "this_month") {
        [start, end] = [firstOfMonth(year, month - 1), firstOfMonth(year, month)];
    } else if (dateRange === "this_year") {
        [start, end] = [firstOfMonth(year, 0), firstOfMonth(year + 1, 0)];
    } else if (dateRange === "custom") {
        if ([dateFrom, dateTo].some((day) => day && !isDay(day))) throw new ApiError(400, "Invalid custom date range provided");
        if (dateFrom && dateTo && dateFrom > dateTo) throw new ApiError(400, "Custom start date must be before the end date");
        start = dateFrom || null;
        end = dateTo ? addDays(dateTo, 1) : null;
    }
    if (!start && !end) return null;
    return { ...(start && { $gte: startOfStoreDay(start) }), ...(end && { $lt: startOfStoreDay(end) }) };
};
