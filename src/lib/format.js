export function formatDateTime(timestamp) {
    if (!timestamp) {
        return "Not available";
    }
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(new Date(timestamp));
}
export function formatNumber(value) {
    return new Intl.NumberFormat(undefined).format(value);
}
//# sourceMappingURL=format.js.map